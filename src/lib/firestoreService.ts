import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { ADMIN_EMAIL, auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  emptyPublicSummary,
  generateId,
  generateJoinCode,
  generateShareToken,
  resolveTemplateExerciseForInstance,
  resolveVariables,
} from './templateUtils';
import type {
  ArchitectProfile,
  AttendeeResponse,
  ExerciseStage,
  InstanceExercise,
  LiveSession,
  ParkingLotItem,
  PublicSummary,
  SummarySlide,
  TemplateExercise,
  TemplateShareCode,
  TemplateVariable,
  UserAccount,
  UserRole,
  WorkshopInstance,
  WorkshopTemplate,
} from '../types/workshop';

// -----------------------------------------------------------------------------
// User Accounts & Admin Role Management
// -----------------------------------------------------------------------------

export async function ensureUserAccountAndProfile(params: {
  uid: string;
  email: string;
  displayName: string;
}): Promise<UserAccount> {
  const { uid, email, displayName } = params;
  const userPath = `users/${uid}`;
  const profilePath = `architectProfiles/${uid}`;
  const cleanEmail = email.trim().toLowerCase().slice(0, 256);
  const isSystemAdmin = cleanEmail === ADMIN_EMAIL;
  const cleanName = (displayName.trim() || cleanEmail.split('@')[0] || 'Architect').slice(0, 120);

  const userRef = doc(db, 'users', uid);
  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  if (!snap.exists()) {
    const initialRole: UserRole = isSystemAdmin ? 'admin' : 'read-only';
    try {
      await setDoc(userRef, {
        uid,
        email: cleanEmail,
        displayName: cleanName,
        role: initialRole,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, userPath);
    }
    try {
      await setDoc(doc(db, 'architectProfiles', uid), {
        uid,
        displayName: cleanName,
        role: initialRole,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, profilePath);
    }
    return {
      uid,
      email: cleanEmail,
      displayName: cleanName,
      role: initialRole,
    };
  }

  const data = snap.data() as UserAccount;
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Authentication session is not active. Please sign in again.');
  }

  const profileRef = doc(db, 'architectProfiles', uid);
  let profileSnap;
  try {
    profileSnap = await getDoc(profileRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, profilePath);
  }

  if (!profileSnap.exists()) {
    try {
      await setDoc(profileRef, {
        uid,
        displayName: data.displayName || cleanName,
        role: data.role,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, profilePath);
    }
  }
  return data;
}

export async function listAllUsersForAdmin(): Promise<UserAccount[]> {
  try {
    const q = query(collection(db, 'users'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserAccount);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function listArchitectProfiles(): Promise<ArchitectProfile[]> {
  try {
    const q = query(
      collection(db, 'architectProfiles'),
      where('role', 'in', ['admin', 'editor', 'read-only']),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ArchitectProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'architectProfiles');
  }
}

export async function adminAssignUserRole(
  targetUid: string,
  newRole: 'editor' | 'read-only',
  displayName: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      role: newRole,
      displayName: displayName.slice(0, 120),
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'architectProfiles', targetUid), {
      role: newRole,
      displayName: displayName.slice(0, 120),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
  }
}

// -----------------------------------------------------------------------------
// Workshop Templates & Exercises
// -----------------------------------------------------------------------------

export async function listAccessibleTemplates(
  uid: string,
  isAdmin: boolean
): Promise<WorkshopTemplate[]> {
  try {
    if (isAdmin) {
      const snap = await getDocs(query(collection(db, 'workshopTemplates'), limit(100)));
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WorkshopTemplate, 'id'>) }));
    }

    const [ownedSnap, catalogSnap, readSnap, writeSnap] = await Promise.all([
      getDocs(query(collection(db, 'workshopTemplates'), where('ownerId', '==', uid), limit(50))),
      getDocs(query(collection(db, 'workshopTemplates'), where('catalogVisible', '==', true), limit(50))),
      getDocs(query(collection(db, 'workshopTemplates'), where('readUserIds', 'array-contains', uid), limit(50))),
      getDocs(query(collection(db, 'workshopTemplates'), where('writeUserIds', 'array-contains', uid), limit(50))),
    ]);

    const merged = new Map<string, WorkshopTemplate>();
    for (const s of [ownedSnap, catalogSnap, readSnap, writeSnap]) {
      for (const d of s.docs) {
        merged.set(d.id, { id: d.id, ...(d.data() as Omit<WorkshopTemplate, 'id'>) });
      }
    }
    return Array.from(merged.values());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'workshopTemplates');
  }
}

export async function getTemplateExercises(templateId: string): Promise<TemplateExercise[]> {
  try {
    const q = query(
      collection(db, 'workshopTemplates', templateId, 'exercises'),
      orderBy('order', 'asc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TemplateExercise, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `workshopTemplates/${templateId}/exercises`);
  }
}

function sanitizeVariables(vars: TemplateVariable[]): TemplateVariable[] {
  return (vars || []).slice(0, 20).map((v, idx) => ({
    key: (v.key || `var_${idx + 1}`).toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 48),
    label: (v.label || `Variable ${idx + 1}`).slice(0, 120),
    type: ['text', 'textarea', 'list', 'date'].includes(v.type) ? v.type : 'text',
    defaultValue: (v.defaultValue || '').slice(0, 2000),
    placeholder: (v.placeholder || '').slice(0, 200),
    required: Boolean(v.required),
  }));
}

function sanitizeStages(stages: ExerciseStage[]): ExerciseStage[] {
  return (stages || []).slice(0, 20).map((s, idx) => ({
    id: (s.id || generateId('stg')).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64),
    title: (s.title || `Stage ${idx + 1}`).slice(0, 180),
    stageType: [
      'facilitator_slide',
      'poll',
      'rating',
      'wordcloud',
      'opentext',
      'structured_feedback',
      'consent_vote',
    ].includes(s.stageType)
      ? s.stageType
      : 'opentext',
    durationMinutes: Math.max(1, Math.min(240, Number(s.durationMinutes) || 5)),
    prompt: (s.prompt || '').slice(0, 2000),
    description: (s.description || '').slice(0, 3000),
    facilitatorNote: (s.facilitatorNote || '').slice(0, 500),
    isAnonymous: Boolean(s.isAnonymous),
    options: (s.options || []).slice(0, 12).map((o) => String(o).slice(0, 200)),
    allowMultiple: Boolean(s.allowMultiple),
    fields: (s.fields || []).slice(0, 8).map((f) => ({
      key: (f.key || 'item').slice(0, 40),
      label: (f.label || 'Item').slice(0, 80),
      prompt: (f.prompt || '').slice(0, 300),
    })),
  }));
}

export async function createWorkshopTemplate(params: {
  ownerId: string;
  ownerName: string;
  title: string;
  description: string;
  catalogVisible: boolean;
  variables: TemplateVariable[];
  exercises: Array<Omit<TemplateExercise, 'id' | 'templateId' | 'createdAt' | 'updatedAt'>>;
}): Promise<string> {
  const templateId = generateId('tpl');
  const templateRef = doc(db, 'workshopTemplates', templateId);
  const cleanExercises = (params.exercises || []).slice(0, 30);

  try {
    // Commit parent template first (Master Gate requires parent to exist before exercises)
    await setDoc(templateRef, {
      title: (params.title || 'Untitled Workshop Template').slice(0, 180),
      description: (params.description || '').slice(0, 1200),
      ownerId: params.ownerId,
      ownerName: (params.ownerName || 'Architect').slice(0, 120),
      catalogVisible: Boolean(params.catalogVisible),
      readUserIds: [],
      writeUserIds: [],
      variables: sanitizeVariables(params.variables),
      exerciseCount: cleanExercises.length,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await Promise.all(
      cleanExercises.map((ex, idx) => {
        const exId = generateId('ex');
        return setDoc(doc(db, 'workshopTemplates', templateId, 'exercises', exId), {
          templateId,
          order: typeof ex.order === 'number' ? ex.order : idx,
          title: (ex.title || `Exercise ${idx + 1}`).slice(0, 180),
          purpose: (ex.purpose || '').slice(0, 2500),
          durationMinutes: Math.max(1, Math.min(480, Number(ex.durationMinutes) || 30)),
          primaryOutcome: (ex.primaryOutcome || '').slice(0, 2500),
          outOfScopeItems: (ex.outOfScopeItems || []).slice(0, 20).map((s) => String(s).slice(0, 300)),
          workingCanvasTemplate: (ex.workingCanvasTemplate || '').slice(0, 5000),
          stages: sanitizeStages(ex.stages || []),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      })
    );

    return templateId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `workshopTemplates/${templateId}`);
  }
}

export async function updateWorkshopTemplateMeta(params: {
  templateId: string;
  title: string;
  description: string;
  variables: TemplateVariable[];
  exerciseCount: number;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'workshopTemplates', params.templateId), {
      title: params.title.slice(0, 180),
      description: params.description.slice(0, 1200),
      variables: sanitizeVariables(params.variables),
      exerciseCount: Math.max(0, Math.min(30, params.exerciseCount)),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `workshopTemplates/${params.templateId}`);
  }
}

export async function saveTemplateExercise(params: {
  templateId: string;
  exerciseId?: string;
  data: Omit<TemplateExercise, 'id' | 'templateId' | 'createdAt' | 'updatedAt'>;
}): Promise<string> {
  const exId = params.exerciseId || generateId('ex');
  const exRef = doc(db, 'workshopTemplates', params.templateId, 'exercises', exId);
  try {
    const existingSnap = params.exerciseId ? await getDoc(exRef) : null;
    const payload = {
      order: Math.max(0, Math.min(100, Number(params.data.order) || 0)),
      title: (params.data.title || 'Untitled Exercise').slice(0, 180),
      purpose: (params.data.purpose || '').slice(0, 2500),
      durationMinutes: Math.max(1, Math.min(480, Number(params.data.durationMinutes) || 30)),
      primaryOutcome: (params.data.primaryOutcome || '').slice(0, 2500),
      outOfScopeItems: (params.data.outOfScopeItems || []).slice(0, 20).map((s) => String(s).slice(0, 300)),
      workingCanvasTemplate: (params.data.workingCanvasTemplate || '').slice(0, 5000),
      stages: sanitizeStages(params.data.stages || []),
      updatedAt: serverTimestamp(),
    };

    if (existingSnap?.exists()) {
      await updateDoc(exRef, payload);
    } else {
      await setDoc(exRef, {
        templateId: params.templateId,
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    return exId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `workshopTemplates/${params.templateId}/exercises/${exId}`);
  }
}

export async function deleteTemplateExercise(templateId: string, exerciseId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'workshopTemplates', templateId, 'exercises', exerciseId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `workshopTemplates/${templateId}/exercises/${exerciseId}`);
  }
}

export async function deleteWorkshopTemplate(templateId: string): Promise<void> {
  try {
    const exercises = await getTemplateExercises(templateId);
    await Promise.all(
      exercises.map((ex) => deleteDoc(doc(db, 'workshopTemplates', templateId, 'exercises', ex.id)))
    );
    await deleteDoc(doc(db, 'workshopTemplates', templateId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `workshopTemplates/${templateId}`);
  }
}

export async function updateTemplateSharing(params: {
  templateId: string;
  catalogVisible: boolean;
  readUserIds: string[];
  writeUserIds: string[];
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'workshopTemplates', params.templateId), {
      catalogVisible: Boolean(params.catalogVisible),
      readUserIds: params.readUserIds.slice(0, 30),
      writeUserIds: params.writeUserIds.slice(0, 30),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `workshopTemplates/${params.templateId}`);
  }
}

export async function listTemplateShareCodes(ownerId: string, templateId: string): Promise<TemplateShareCode[]> {
  try {
    const q = query(
      collection(db, 'templateShareCodes'),
      where('ownerId', '==', ownerId),
      where('templateId', '==', templateId),
      limit(10)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as TemplateShareCode);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'templateShareCodes');
  }
}

export async function createTemplateShareCode(params: {
  templateId: string;
  mode: 'read' | 'write';
  ownerId: string;
}): Promise<string> {
  const code = generateShareToken(16);
  try {
    await setDoc(doc(db, 'templateShareCodes', code), {
      code,
      templateId: params.templateId,
      mode: params.mode,
      ownerId: params.ownerId,
      active: true,
      createdAt: serverTimestamp(),
    });
    return code;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `templateShareCodes/${code}`);
  }
}

export async function deleteTemplateShareCode(code: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'templateShareCodes', code));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `templateShareCodes/${code}`);
  }
}

export async function claimTemplateShareCode(code: string, uid: string): Promise<{ templateId: string; mode: 'read' | 'write' }> {
  try {
    const codeSnap = await getDoc(doc(db, 'templateShareCodes', code.trim()));
    if (!codeSnap.exists()) {
      throw new Error('Share code not found or expired.');
    }
    const codeData = codeSnap.data() as TemplateShareCode;
    if (!codeData.active) {
      throw new Error('This share code has been deactivated by the template owner.');
    }

    const tplRef = doc(db, 'workshopTemplates', codeData.templateId);
    const tplSnap = await getDoc(tplRef);
    if (!tplSnap.exists()) {
      throw new Error('Referenced template no longer exists.');
    }
    const tplData = tplSnap.data() as WorkshopTemplate;

    if (codeData.mode === 'read') {
      const nextRead = tplData.readUserIds.includes(uid)
        ? tplData.readUserIds
        : [...tplData.readUserIds, uid].slice(0, 30);
      await updateDoc(tplRef, {
        readUserIds: nextRead,
        lastClaimCode: codeData.code,
        updatedAt: serverTimestamp(),
      });
    } else {
      const nextWrite = tplData.writeUserIds.includes(uid)
        ? tplData.writeUserIds
        : [...tplData.writeUserIds, uid].slice(0, 30);
      await updateDoc(tplRef, {
        writeUserIds: nextWrite,
        lastClaimCode: codeData.code,
        updatedAt: serverTimestamp(),
      });
    }

    return { templateId: codeData.templateId, mode: codeData.mode };
  } catch (err) {
    if (err instanceof Error && !err.message.includes('permission')) throw err;
    handleFirestoreError(err, OperationType.UPDATE, `templateShareCodes/${code}`);
  }
}

// -----------------------------------------------------------------------------
// Customer Workshop Instances (Owned & Archived under Launching Architect)
// -----------------------------------------------------------------------------

export async function listMyWorkshopInstances(uid: string): Promise<WorkshopInstance[]> {
  try {
    const q = query(
      collection(db, 'workshopInstances'),
      where('hostId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WorkshopInstance, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'workshopInstances');
  }
}

export async function getWorkshopInstance(instanceId: string): Promise<WorkshopInstance | null> {
  try {
    const snap = await getDoc(doc(db, 'workshopInstances', instanceId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<WorkshopInstance, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `workshopInstances/${instanceId}`);
  }
}

export async function getInstanceExercises(instanceId: string): Promise<InstanceExercise[]> {
  try {
    const q = query(
      collection(db, 'workshopInstances', instanceId, 'exercises'),
      orderBy('order', 'asc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<InstanceExercise, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `workshopInstances/${instanceId}/exercises`);
  }
}

export async function createWorkshopInstanceFromTemplate(params: {
  template: WorkshopTemplate;
  templateExercises: TemplateExercise[];
  hostId: string;
  hostName: string;
  title: string;
  customerName: string;
  variableValues: Record<string, string>;
}): Promise<string> {
  const instanceId = generateId('inst');
  const instanceRef = doc(db, 'workshopInstances', instanceId);

  const cleanValues: Record<string, string> = {};
  for (const [k, v] of Object.entries(params.variableValues || {}).slice(0, 40)) {
    cleanValues[k.slice(0, 48)] = String(v || '').slice(0, 3000);
  }
  if (!cleanValues.customer_name) {
    cleanValues.customer_name = params.customerName.slice(0, 160);
  }

  try {
    await setDoc(instanceRef, {
      hostId: params.hostId,
      hostName: (params.hostName || 'Architect').slice(0, 120),
      sourceTemplateId: params.template.id,
      sourceTemplateTitle: params.template.title.slice(0, 180),
      title: resolveVariables(params.title || params.template.title, cleanValues, params.template.variables).slice(0, 180),
      customerName: (params.customerName || cleanValues.customer_name || 'Customer').slice(0, 160),
      status: 'draft',
      variableValues: cleanValues,
      parkingLot: [],
      activeSessionId: '',
      summaryDeck: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await Promise.all(
      params.templateExercises.slice(0, 30).map((ex) => {
        const exId = generateId('iex');
        const resolved = resolveTemplateExerciseForInstance(ex, cleanValues, params.template.variables);
        return setDoc(doc(db, 'workshopInstances', instanceId, 'exercises', exId), {
          instanceId,
          hostId: params.hostId,
          ...resolved,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      })
    );

    return instanceId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `workshopInstances/${instanceId}`);
  }
}

export async function updateInstanceParameters(params: {
  instanceId: string;
  title: string;
  customerName: string;
  variableValues: Record<string, string>;
  templateExercises?: TemplateExercise[];
  templateVariables?: TemplateVariable[];
  currentExercises?: InstanceExercise[];
}): Promise<void> {
  try {
    const cleanValues: Record<string, string> = {};
    for (const [k, v] of Object.entries(params.variableValues || {}).slice(0, 40)) {
      cleanValues[k.slice(0, 48)] = String(v || '').slice(0, 3000);
    }

    await updateDoc(doc(db, 'workshopInstances', params.instanceId), {
      title: params.title.slice(0, 180),
      customerName: params.customerName.slice(0, 160),
      variableValues: cleanValues,
      updatedAt: serverTimestamp(),
    });

    // If source template exercises are provided and unlocked, re-resolve placeholders onto instance exercises
    if (params.templateExercises && params.currentExercises) {
      await Promise.all(
        params.currentExercises.map(async (instEx, idx) => {
          if (instEx.isLocked) return;
          const tplEx = params.templateExercises?.[idx];
          if (!tplEx) return;
          const resolved = resolveTemplateExerciseForInstance(tplEx, cleanValues, params.templateVariables || []);
          await updateDoc(doc(db, 'workshopInstances', params.instanceId, 'exercises', instEx.id), {
            order: resolved.order,
            title: resolved.title,
            purpose: resolved.purpose,
            durationMinutes: resolved.durationMinutes,
            primaryOutcome: resolved.primaryOutcome,
            outOfScopeItems: resolved.outOfScopeItems,
            workingCanvasTemplate: resolved.workingCanvasTemplate,
            stages: resolved.stages,
            updatedAt: serverTimestamp(),
          });
        })
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `workshopInstances/${params.instanceId}`);
  }
}

export async function updateInstanceExercise(params: {
  instanceId: string;
  exerciseId: string;
  data: Partial<Pick<InstanceExercise, 'title' | 'purpose' | 'durationMinutes' | 'primaryOutcome' | 'outOfScopeItems' | 'workingCanvasTemplate' | 'stages'>>;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'workshopInstances', params.instanceId, 'exercises', params.exerciseId), {
      ...(params.data.title !== undefined ? { title: params.data.title.slice(0, 180) } : {}),
      ...(params.data.purpose !== undefined ? { purpose: params.data.purpose.slice(0, 2500) } : {}),
      ...(params.data.durationMinutes !== undefined ? { durationMinutes: params.data.durationMinutes } : {}),
      ...(params.data.primaryOutcome !== undefined ? { primaryOutcome: params.data.primaryOutcome.slice(0, 2500) } : {}),
      ...(params.data.outOfScopeItems !== undefined ? { outOfScopeItems: params.data.outOfScopeItems.slice(0, 20) } : {}),
      ...(params.data.workingCanvasTemplate !== undefined ? { workingCanvasTemplate: params.data.workingCanvasTemplate.slice(0, 5000) } : {}),
      ...(params.data.stages !== undefined ? { stages: sanitizeStages(params.data.stages) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `workshopInstances/${params.instanceId}/exercises/${params.exerciseId}`);
  }
}

export async function confirmInstanceExerciseDecision(params: {
  instanceId: string;
  exerciseId: string;
  confirmedCanvasText: string;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'workshopInstances', params.instanceId, 'exercises', params.exerciseId), {
      confirmedCanvasText: params.confirmedCanvasText.slice(0, 5000),
      isLocked: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `workshopInstances/${params.instanceId}/exercises/${params.exerciseId}`);
  }
}

export async function updateInstanceParkingLot(
  instanceId: string,
  parkingLot: ParkingLotItem[]
): Promise<void> {
  try {
    await updateDoc(doc(db, 'workshopInstances', instanceId), {
      parkingLot: parkingLot.slice(0, 50),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `workshopInstances/${instanceId}`);
  }
}

export async function saveInstanceSummaryDeck(
  instanceId: string,
  slides: SummarySlide[]
): Promise<void> {
  try {
    await updateDoc(doc(db, 'workshopInstances', instanceId), {
      summaryDeck: slides.slice(0, 25),
      status: 'completed',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `workshopInstances/${instanceId}`);
  }
}

// -----------------------------------------------------------------------------
// Live Presentation Sessions, Join Codes & Attendee Submissions
// -----------------------------------------------------------------------------

export async function startOrResumeLiveSession(params: {
  instance: WorkshopInstance;
  exercises: InstanceExercise[];
}): Promise<LiveSession> {
  const { instance, exercises } = params;
  const firstExercise = exercises[0];
  const firstStage: ExerciseStage = firstExercise?.stages?.[0] || {
    id: 'stage_intro',
    title: firstExercise?.title || 'Welcome',
    stageType: 'facilitator_slide',
    durationMinutes: 5,
    prompt: firstExercise?.purpose || instance.title,
    description: firstExercise?.primaryOutcome || '',
    isAnonymous: true,
    options: [],
    allowMultiple: false,
    fields: [],
  };

  try {
    if (instance.activeSessionId) {
      const existingRef = doc(db, 'liveSessions', instance.activeSessionId);
      const existingSnap = await getDoc(existingRef);
      if (existingSnap.exists()) {
        const data = existingSnap.data() as Omit<LiveSession, 'id'>;
        if (!data.isActive) {
          await updateDoc(existingRef, {
            isActive: true,
            acceptingResponses: true,
            showResultsToAttendees: false,
            activeExerciseId: firstExercise?.id || data.activeExerciseId,
            activeExerciseTitle: firstExercise?.title || data.activeExerciseTitle,
            activeStageId: firstStage.id,
            activeStage: firstStage,
            workingCanvasLive: firstExercise?.confirmedCanvasText || firstExercise?.workingCanvasTemplate || '',
            publicSummary: emptyPublicSummary(),
            updatedAt: serverTimestamp(),
          });
          await updateDoc(doc(db, 'joinCodes', data.joinCode), {
            isActive: true,
            workshopTitle: instance.title.slice(0, 180),
            customerName: instance.customerName.slice(0, 160),
            updatedAt: serverTimestamp(),
          });
          await updateDoc(doc(db, 'workshopInstances', instance.id), {
            status: 'live',
            activeSessionId: existingSnap.id,
            updatedAt: serverTimestamp(),
          });
        }
        const refreshed = await getDoc(existingRef);
        return { id: refreshed.id, ...(refreshed.data() as Omit<LiveSession, 'id'>) };
      }
    }

    const sessionId = generateId('sess');
    const joinCode = generateJoinCode(6);

    await setDoc(doc(db, 'liveSessions', sessionId), {
      instanceId: instance.id,
      hostId: instance.hostId,
      workshopTitle: instance.title.slice(0, 180),
      customerName: instance.customerName.slice(0, 160),
      joinCode,
      isActive: true,
      acceptingResponses: true,
      showResultsToAttendees: false,
      activeExerciseId: firstExercise?.id || '',
      activeExerciseTitle: firstExercise?.title || instance.title,
      activeStageId: firstStage.id,
      activeStage: firstStage,
      workingCanvasLive: (firstExercise?.confirmedCanvasText || firstExercise?.workingCanvasTemplate || '').slice(0, 5000),
      publicSummary: emptyPublicSummary(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'joinCodes', joinCode), {
      code: joinCode,
      sessionId,
      instanceId: instance.id,
      hostId: instance.hostId,
      workshopTitle: instance.title.slice(0, 180),
      customerName: instance.customerName.slice(0, 160),
      isActive: true,
      updatedAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'workshopInstances', instance.id), {
      status: 'live',
      activeSessionId: sessionId,
      updatedAt: serverTimestamp(),
    });

    const createdSnap = await getDoc(doc(db, 'liveSessions', sessionId));
    return { id: createdSnap.id, ...(createdSnap.data() as Omit<LiveSession, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `liveSessions (${instance.id})`);
  }
}

export async function updateLiveSessionStage(params: {
  sessionId: string;
  activeExerciseId: string;
  activeExerciseTitle: string;
  activeStage: ExerciseStage;
  acceptingResponses: boolean;
  showResultsToAttendees: boolean;
  workingCanvasLive: string;
  publicSummary: PublicSummary;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'liveSessions', params.sessionId), {
      isActive: true,
      activeExerciseId: params.activeExerciseId,
      activeExerciseTitle: params.activeExerciseTitle.slice(0, 180),
      activeStageId: params.activeStage.id,
      activeStage: params.activeStage,
      acceptingResponses: params.acceptingResponses,
      showResultsToAttendees: params.showResultsToAttendees,
      workingCanvasLive: params.workingCanvasLive.slice(0, 5000),
      publicSummary: params.publicSummary,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `liveSessions/${params.sessionId}`);
  }
}

export async function publishLiveCanvasAndSummary(params: {
  sessionId: string;
  workingCanvasLive: string;
  publicSummary: PublicSummary;
  showResultsToAttendees: boolean;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'liveSessions', params.sessionId), {
      workingCanvasLive: params.workingCanvasLive.slice(0, 5000),
      publicSummary: params.publicSummary,
      showResultsToAttendees: params.showResultsToAttendees,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `liveSessions/${params.sessionId}`);
  }
}

export async function endLiveSession(session: LiveSession): Promise<void> {
  try {
    await updateDoc(doc(db, 'liveSessions', session.id), {
      isActive: false,
      acceptingResponses: false,
      showResultsToAttendees: session.showResultsToAttendees,
      activeExerciseId: session.activeExerciseId,
      activeExerciseTitle: session.activeExerciseTitle,
      activeStageId: session.activeStageId,
      activeStage: session.activeStage,
      workingCanvasLive: session.workingCanvasLive,
      publicSummary: session.publicSummary,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'joinCodes', session.joinCode), {
      isActive: false,
      workshopTitle: session.workshopTitle,
      customerName: session.customerName,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'workshopInstances', session.instanceId), {
      status: 'completed',
      activeSessionId: session.id,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `liveSessions/${session.id}`);
  }
}

export async function listSessionResponses(sessionId: string): Promise<AttendeeResponse[]> {
  try {
    const q = query(collection(db, 'liveSessions', sessionId, 'responses'), limit(500));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttendeeResponse, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `liveSessions/${sessionId}/responses`);
  }
}

export async function lookupJoinCode(code: string): Promise<{ sessionId: string; isActive: boolean } | null> {
  const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleanCode.length < 6) return null;
  try {
    const snap = await getDoc(doc(db, 'joinCodes', cleanCode));
    if (!snap.exists()) return null;
    const data = snap.data() as { sessionId: string; isActive: boolean };
    return data;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `joinCodes/${cleanCode}`);
  }
}

export async function submitAttendeeResponse(params: {
  sessionId: string;
  instanceId: string;
  exerciseId: string;
  stageId: string;
  stageType: Exclude<ExerciseStage['stageType'], 'facilitator_slide'>;
  isAnonymous: boolean;
  participantLabel?: string;
  selectedOptions?: string[];
  ratingValue?: number;
  textValue?: string;
  structuredValues?: Record<string, string>;
  consentVote?: '' | 'green' | 'amber' | 'red';
  reservationOrObjection?: string;
  proposedAmendment?: string;
}): Promise<string> {
  const responseId = generateId('resp');
  try {
    await setDoc(doc(db, 'liveSessions', params.sessionId, 'responses', responseId), {
      sessionId: params.sessionId,
      instanceId: params.instanceId,
      exerciseId: params.exerciseId,
      stageId: params.stageId,
      stageType: params.stageType,
      isAnonymous: Boolean(params.isAnonymous),
      participantLabel: params.isAnonymous ? '' : (params.participantLabel || '').trim().slice(0, 120),
      selectedOptions: (params.selectedOptions || []).slice(0, 10).map((s) => String(s).slice(0, 200)),
      ratingValue: Number(params.ratingValue) || 0,
      textValue: (params.textValue || '').trim().slice(0, 1500),
      structuredValues: params.structuredValues || {},
      consentVote: params.consentVote || '',
      reservationOrObjection: (params.reservationOrObjection || '').trim().slice(0, 1500),
      proposedAmendment: (params.proposedAmendment || '').trim().slice(0, 1500),
      createdAt: serverTimestamp(),
    });
    return responseId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `liveSessions/${params.sessionId}/responses/${responseId}`);
  }
}
