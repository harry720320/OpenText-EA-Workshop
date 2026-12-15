import JSZip from 'jszip';
import PptxGenJS from 'pptxgenjs';
import {
  createDefaultStage,
  DEFAULT_WORKSHOP_THEME,
  ensureAccessibleTheme,
  generateId,
} from './templateUtils';
import type {
  ExerciseStage,
  StageType,
  SummarySlide,
  TemplateExercise,
  WorkshopInstance,
  WorkshopStyleTheme,
} from '../types/workshop';

export interface ParsedPptxSlide {
  index: number;
  title: string;
  subtitle: string;
  bullets: string[];
  notes: string;
  layoutHint: 'title' | 'bullets' | 'two_column' | 'section' | 'visual';
  imageDataUrl?: string;
  suggestedStageType: StageType;
}

export interface ParsedPptxResult {
  fileName: string;
  deckTitle: string;
  theme: WorkshopStyleTheme;
  slides: ParsedPptxSlide[];
}

function normalizeHex(raw: string | null | undefined, fallback: string): string {
  if (!raw) return fallback;
  const clean = raw.replace(/[^0-9a-fA-F]/g, '').slice(0, 6);
  if (clean.length === 6) return `#${clean.toUpperCase()}`;
  return fallback;
}

function parseXml(xmlText: string): Document {
  return new DOMParser().parseFromString(xmlText, 'application/xml');
}

function getElementsByLocalName(root: Element | Document, localName: string): Element[] {
  const all = Array.from(root.getElementsByTagName('*'));
  return all.filter((el) => el.localName === localName);
}

function extractColorFromSchemeNode(parent: Element | undefined, fallback: string): string {
  if (!parent) return fallback;
  const srgb = getElementsByLocalName(parent, 'srgbClr')[0];
  if (srgb) {
    return normalizeHex(srgb.getAttribute('val'), fallback);
  }
  const sys = getElementsByLocalName(parent, 'sysClr')[0];
  if (sys) {
    return normalizeHex(sys.getAttribute('lastClr') || sys.getAttribute('val'), fallback);
  }
  return fallback;
}

function extractThemeFromXml(themeXml: string, fileName: string): WorkshopStyleTheme {
  const doc = parseXml(themeXml);
  const themeEl = getElementsByLocalName(doc, 'theme')[0];
  const themeName = themeEl?.getAttribute('name')?.trim() || `${fileName.replace(/\.pptx$/i, '')} Style`;

  const clrScheme = getElementsByLocalName(doc, 'clrScheme')[0];
  const byName = (tag: string) => (clrScheme ? getElementsByLocalName(clrScheme, tag)[0] : undefined);

  const dk1 = extractColorFromSchemeNode(byName('dk1'), '#0F172A');
  const lt1 = extractColorFromSchemeNode(byName('lt1'), '#FFFFFF');
  const dk2 = extractColorFromSchemeNode(byName('dk2'), '#1E293B');
  const lt2 = extractColorFromSchemeNode(byName('lt2'), '#F8FAFC');
  const accent1 = extractColorFromSchemeNode(byName('accent1'), '#0B5FFF');
  const accent2 = extractColorFromSchemeNode(byName('accent2'), '#2563EB');

  const majorFontEl = getElementsByLocalName(doc, 'majorFont')[0];
  const minorFontEl = getElementsByLocalName(doc, 'minorFont')[0];
  const majorLatin = majorFontEl ? getElementsByLocalName(majorFontEl, 'latin')[0]?.getAttribute('typeface') : '';
  const minorLatin = minorFontEl ? getElementsByLocalName(minorFontEl, 'latin')[0]?.getAttribute('typeface') : '';

  const sanitizeFont = (f: string | null | undefined, fallback: string) => {
    if (!f || f.startsWith('+')) return fallback;
    return f.trim().slice(0, 60) || fallback;
  };

  return ensureAccessibleTheme({
    name: themeName.slice(0, 100),
    sourceFileName: fileName,
    primaryColor: accent1,
    secondaryColor: dk2,
    accentColor: accent2,
    backgroundColor: lt2,
    surfaceColor: lt1,
    textColor: dk1,
    mutedTextColor: '#475569',
    headingFont: sanitizeFont(majorLatin, DEFAULT_WORKSHOP_THEME.headingFont),
    bodyFont: sanitizeFont(minorLatin, DEFAULT_WORKSHOP_THEME.bodyFont),
  });
}

function resolveZipRelativePath(baseDir: string, target: string): string {
  if (!target) return '';
  if (target.startsWith('/')) return target.slice(1);
  const parts = `${baseDir}/${target}`.split('/');
  const resolved: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') resolved.pop();
    else resolved.push(part);
  }
  return resolved.join('/');
}

async function parseRelationships(zip: JSZip, relsPath: string): Promise<Record<string, { type: string; target: string }>> {
  const file = zip.file(relsPath);
  if (!file) return {};
  const xml = await file.async('text');
  const doc = parseXml(xml);
  const rels: Record<string, { type: string; target: string }> = {};
  for (const rel of getElementsByLocalName(doc, 'Relationship')) {
    const id = rel.getAttribute('Id') || '';
    const type = rel.getAttribute('Type') || '';
    const target = rel.getAttribute('Target') || '';
    if (id && target) {
      rels[id] = { type, target };
    }
  }
  return rels;
}

function extractParagraphsFromElement(el: Element): string[] {
  const paragraphs = getElementsByLocalName(el, 'p');
  const lines: string[] = [];
  for (const p of paragraphs) {
    const textRuns = getElementsByLocalName(p, 't');
    const joined = textRuns
      .map((t) => t.textContent || '')
      .join('')
      .replace(/\s+/g, ' ')
      .trim();
    if (joined) lines.push(joined);
  }
  return lines;
}

async function compressImageBlobToDataUrl(blob: Blob, maxWidth = 720): Promise<string | undefined> {
  if (typeof document === 'undefined' || typeof createImageBitmap === 'undefined') return undefined;
  if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(blob.type)) return undefined;

  try {
    const bitmap = await createImageBitmap(blob);
    const scale = Math.min(1, maxWidth / Math.max(1, bitmap.width));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return undefined;
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    let quality = 0.68;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length > 32000) {
      quality = 0.45;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }
    return dataUrl.length <= 36000 ? dataUrl : undefined;
  } catch {
    return undefined;
  }
}

function getMimeFromExt(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase() || '';
  if (ext === 'png') return 'image/png';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'gif') return 'image/gif';
  return '';
}

export async function parsePptxFile(file: File): Promise<ParsedPptxResult> {
  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);

  // 1. Theme extraction
  const themeEntryName = Object.keys(zip.files)
    .filter((k) => /^ppt\/theme\/theme\d+\.xml$/i.test(k))
    .sort()[0];
  let theme: WorkshopStyleTheme = {
    ...DEFAULT_WORKSHOP_THEME,
    sourceFileName: file.name,
  };
  if (themeEntryName) {
    const themeXml = await zip.file(themeEntryName)!.async('text');
    theme = extractThemeFromXml(themeXml, file.name);
  }

  // 2. Determine ordered slide paths
  let slidePaths: string[] = [];
  const presFile = zip.file('ppt/presentation.xml');
  const presRels = await parseRelationships(zip, 'ppt/_rels/presentation.xml.rels');

  if (presFile) {
    const presDoc = parseXml(await presFile.async('text'));
    const sldIds = getElementsByLocalName(presDoc, 'sldId');
    for (const sld of sldIds) {
      const rId =
        sld.getAttribute('r:id') ||
        sld.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') ||
        '';
      const rel = presRels[rId];
      if (rel?.target) {
        const resolved = resolveZipRelativePath('ppt', rel.target);
        if (zip.file(resolved)) slidePaths.push(resolved);
      }
    }
  }

  if (slidePaths.length === 0) {
    slidePaths = Object.keys(zip.files)
      .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
      .sort((a, b) => {
        const numA = parseInt(a.match(/slide(\d+)\.xml$/i)?.[1] || '0', 10);
        const numB = parseInt(b.match(/slide(\d+)\.xml$/i)?.[1] || '0', 10);
        return numA - numB;
      });
  }

  if (slidePaths.length === 0) {
    throw new Error('No PowerPoint slides found inside this .pptx archive.');
  }

  // 3. Parse each slide cleanly
  const slides: ParsedPptxSlide[] = [];
  for (let idx = 0; idx < slidePaths.length; idx += 1) {
    const slidePath = slidePaths[idx];
    const slideXml = await zip.file(slidePath)!.async('text');
    const slideDoc = parseXml(slideXml);
    const shapes = getElementsByLocalName(slideDoc, 'sp');

    let title = '';
    let subtitle = '';
    const bullets: string[] = [];
    let bodyShapeCount = 0;

    for (const sp of shapes) {
      const ph = getElementsByLocalName(sp, 'ph')[0];
      const phType = (ph?.getAttribute('type') || '').toLowerCase();
      const lines = extractParagraphsFromElement(sp);
      if (lines.length === 0) continue;

      if (phType === 'title' || phType === 'ctrtitle') {
        if (!title) title = lines.join(' — ');
        else bullets.push(...lines);
      } else if (phType === 'subtitle') {
        subtitle = lines.join(' ');
      } else if (phType === 'ftr' || phType === 'dt' || phType === 'sldnum') {
        // Skip slide footer/date/number chrome
      } else {
        bodyShapeCount += 1;
        bullets.push(...lines);
      }
    }

    if (!title && bullets.length > 0) {
      title = bullets.shift() || `Slide ${idx + 1}`;
    }
    if (!title) {
      title = `Slide ${idx + 1}`;
    }

    // Notes + embedded image thumbnail via slide rels
    const slideBaseName = slidePath.split('/').pop() || '';
    const slideRels = await parseRelationships(zip, `ppt/slides/_rels/${slideBaseName}.rels`);
    let notes = '';
    let imageDataUrl: string | undefined;

    for (const rel of Object.values(slideRels)) {
      if (rel.type.includes('notesSlide') && !notes) {
        const notesPath = resolveZipRelativePath('ppt/slides', rel.target);
        const notesFile = zip.file(notesPath);
        if (notesFile) {
          const notesDoc = parseXml(await notesFile.async('text'));
          const noteLines: string[] = [];
          for (const sp of getElementsByLocalName(notesDoc, 'sp')) {
            const ph = getElementsByLocalName(sp, 'ph')[0];
            const phType = (ph?.getAttribute('type') || '').toLowerCase();
            if (phType === 'sldimg' || phType === 'sldnum' || phType === 'ftr' || phType === 'dt') continue;
            noteLines.push(...extractParagraphsFromElement(sp));
          }
          notes = noteLines.join('\n').trim();
        }
      } else if (rel.type.includes('/image') && !imageDataUrl) {
        const imgPath = resolveZipRelativePath('ppt/slides', rel.target);
        const mime = getMimeFromExt(imgPath);
        const imgFile = mime ? zip.file(imgPath) : null;
        if (imgFile) {
          const u8 = await imgFile.async('uint8array');
          const copy = new Uint8Array(u8.byteLength);
          copy.set(u8);
          const blob = new Blob([copy.buffer], { type: mime });
          imageDataUrl = await compressImageBlobToDataUrl(blob);
        }
      }
    }

    const cleanTitle = title.slice(0, 180);
    const cleanBullets = bullets.slice(0, 12).map((b) => b.slice(0, 380));
    const lowerTitle = cleanTitle.toLowerCase();

    let layoutHint: ParsedPptxSlide['layoutHint'] = 'bullets';
    if (idx === 0 || (subtitle && cleanBullets.length === 0)) layoutHint = 'title';
    else if (imageDataUrl && cleanBullets.length <= 2) layoutHint = 'visual';
    else if (bodyShapeCount >= 2 && cleanBullets.length >= 2) layoutHint = 'two_column';
    else if (cleanBullets.length === 0 && !imageDataUrl) layoutHint = 'section';

    let suggestedStageType: StageType = 'presentation_slide';
    if (/\b(agenda|schedule|break|coffee|lunch|timeline)\b/i.test(lowerTitle)) {
      suggestedStageType = 'agenda_break';
    } else if (/\b(q&a|q\s*&\s*a|questions|ask us)\b/i.test(lowerTitle)) {
      suggestedStageType = 'qa_queue';
    } else if (/\b(whiteboard|brainstorm|ideation|retro)\b/i.test(lowerTitle)) {
      suggestedStageType = 'whiteboard';
    } else if (/\b(matrix|prioriti|impact vs effort)\b/i.test(lowerTitle)) {
      suggestedStageType = 'matrix_2x2';
    } else if (/\b(action|next steps|owner|decision register)\b/i.test(lowerTitle)) {
      suggestedStageType = 'action_register';
    } else if (imageDataUrl && cleanBullets.length <= 2) {
      suggestedStageType = 'media_slide';
    }

    slides.push({
      index: idx,
      title: cleanTitle,
      subtitle: subtitle.slice(0, 500),
      bullets: cleanBullets,
      notes: notes.slice(0, 2800),
      layoutHint,
      imageDataUrl,
      suggestedStageType,
    });
  }

  return {
    fileName: file.name,
    deckTitle: slides[0]?.title || file.name.replace(/\.pptx$/i, ''),
    theme,
    slides,
  };
}

export function parsedSlidesToStages(
  slides: ParsedPptxSlide[],
  overrideTypes?: Record<number, StageType>
): ExerciseStage[] {
  return slides.map((s) => {
    const stageType = overrideTypes?.[s.index] || s.suggestedStageType || 'presentation_slide';
    const base = createDefaultStage(stageType, s.title);
    base.id = generateId('stg');
    base.title = s.title;
    base.prompt = s.subtitle || s.title;
    base.description =
      s.bullets.length > 0
        ? s.bullets.map((b) => `• ${b}`).join('\n')
        : s.subtitle || '';
    base.facilitatorNote = s.notes.split('\n')[0]?.slice(0, 480) || '';
    base.facilitatorView = {
      notes: s.notes || (s.bullets.length ? s.bullets.join('\n') : ''),
      layoutHint: s.layoutHint === 'visual' ? 'visual' : s.layoutHint,
      bullets: s.bullets,
      privateCue: s.notes ? 'Speaker notes imported from PowerPoint.' : '',
    };

    if (stageType === 'media_slide' && s.imageDataUrl) {
      base.mediaConfig = {
        kind: 'image',
        url: s.imageDataUrl,
        caption: s.bullets.join(' · ') || s.subtitle || s.title,
        altText: s.title,
      };
    } else if (stageType === 'agenda_break') {
      base.agendaConfig = {
        mode: /\b(break|coffee|lunch)\b/i.test(s.title) ? 'break' : 'agenda',
        resumeAtLabel: '',
        items:
          s.bullets.length > 0
            ? s.bullets.slice(0, 12).map((b, bIdx) => ({
                time: `Slot ${bIdx + 1}`,
                title: b.slice(0, 140),
                durationMinutes: 10,
              }))
            : base.agendaConfig?.items || [],
      };
    }

    return base;
  });
}

export function groupParsedSlidesIntoExercises(
  slides: ParsedPptxSlide[],
  overrideTypes?: Record<number, StageType>,
  applyTheme?: WorkshopStyleTheme | null
): Array<Omit<TemplateExercise, 'id' | 'templateId' | 'createdAt' | 'updatedAt'>> {
  const stages = parsedSlidesToStages(slides, overrideTypes);
  if (stages.length === 0) return [];

  // Group every ~8 slides into clean navigable sections (so stage arrays never approach limits)
  const chunkSize = 8;
  const exercises: Array<Omit<TemplateExercise, 'id' | 'templateId' | 'createdAt' | 'updatedAt'>> = [];
  for (let i = 0; i < stages.length; i += chunkSize) {
    const chunk = stages.slice(i, i + chunkSize);
    const secIdx = Math.floor(i / chunkSize);
    const firstSlideTitle = chunk[0]?.title || `Imported Section ${secIdx + 1}`;
    exercises.push({
      order: secIdx,
      title:
        stages.length <= chunkSize
          ? firstSlideTitle
          : `Section ${secIdx + 1}: ${firstSlideTitle}`.slice(0, 160),
      purpose: chunk[0]?.prompt || 'Imported PowerPoint presentation flow & interactive activities.',
      durationMinutes: Math.max(5, chunk.reduce((acc, st) => acc + (st.durationMinutes || 5), 0)),
      primaryOutcome: 'Align participants around shared context and interactive workshop outcomes.',
      outOfScopeItems: [],
      workingCanvasTemplate: '',
      stages: chunk,
      styleOverride: applyTheme || null,
    });
  }
  return exercises;
}

export async function exportSummaryDeckToPptx(params: {
  instance: WorkshopInstance;
  slides: SummarySlide[];
  theme?: WorkshopStyleTheme | null;
}): Promise<void> {
  const { instance, slides } = params;
  const theme = ensureAccessibleTheme(params.theme || instance.styleTheme || DEFAULT_WORKSHOP_THEME);
  const stripHash = (hex: string) => hex.replace('#', '').toUpperCase();

  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  pptx.author = instance.hostName || 'Enterprise Architect';
  pptx.company = 'OpenText';
  pptx.subject = `${instance.customerName} — ${instance.title}`;
  pptx.title = `${instance.title} Executive Readout`;

  const primary = stripHash(theme.primaryColor);
  const secondary = stripHash(theme.secondaryColor);
  const bg = stripHash(theme.backgroundColor);
  const surface = stripHash(theme.surfaceColor);
  const ink = stripHash(theme.textColor);
  const muted = stripHash(theme.mutedTextColor);
  const headFont = theme.headingFont || 'Segoe UI';
  const bodyFont = theme.bodyFont || 'Segoe UI';

  slides.forEach((slide, idx) => {
    const s = pptx.addSlide();
    const isCover = slide.layout === 'title' || idx === 0;

    s.background = { color: isCover ? secondary : bg };

    // Top brand accent strip
    s.addShape('rect', {
      x: 0,
      y: 0,
      w: 10,
      h: 0.08,
      fill: { color: primary },
      line: { color: primary, width: 0 },
    });

    // Kicker
    s.addText((slide.kicker || `${instance.customerName} · Workshop Readout`).toUpperCase(), {
      x: 0.6,
      y: isCover ? 0.85 : 0.35,
      w: 8.8,
      h: 0.32,
      fontFace: bodyFont,
      fontSize: 10,
      bold: true,
      color: isCover ? '93C5FD' : primary,
    });

    // Title
    s.addText(slide.title || `Slide ${idx + 1}`, {
      x: 0.6,
      y: isCover ? 1.25 : 0.68,
      w: 8.8,
      h: isCover ? 0.95 : 0.62,
      fontFace: headFont,
      fontSize: isCover ? 28 : 21,
      bold: true,
      color: isCover ? 'FFFFFF' : ink,
      valign: 'top',
    });

    // Subtitle / executive summary
    let cursorY = isCover ? 2.28 : 1.36;
    if (slide.summary) {
      s.addText(slide.summary, {
        x: 0.6,
        y: cursorY,
        w: 8.8,
        h: 0.65,
        fontFace: bodyFont,
        fontSize: isCover ? 13 : 11.5,
        color: isCover ? 'CBD5E1' : muted,
        valign: 'top',
      });
      cursorY += 0.72;
    }

    // Metrics cards row
    if (slide.metrics?.length) {
      const count = Math.min(3, slide.metrics.length);
      const cardW = (8.8 - (count - 1) * 0.25) / count;
      slide.metrics.slice(0, 3).forEach((m, mIdx) => {
        const cx = 0.6 + mIdx * (cardW + 0.25);
        s.addShape('roundRect', {
          x: cx,
          y: cursorY,
          w: cardW,
          h: 1.05,
          rectRadius: 0.08,
          fill: { color: isCover ? '1E293B' : surface },
          line: { color: isCover ? '334155' : 'E2E8F0', width: 1 },
        });
        s.addText(String(m.value || ''), {
          x: cx + 0.16,
          y: cursorY + 0.14,
          w: cardW - 0.32,
          h: 0.42,
          fontFace: headFont,
          fontSize: 20,
          bold: true,
          color: isCover ? 'FFFFFF' : primary,
        });
        s.addText(`${m.label}${m.detail ? ` — ${m.detail}` : ''}`, {
          x: cx + 0.16,
          y: cursorY + 0.6,
          w: cardW - 0.32,
          h: 0.35,
          fontFace: bodyFont,
          fontSize: 9.5,
          color: isCover ? 'CBD5E1' : muted,
        });
      });
      cursorY += 1.24;
    }

    const hasImage = Boolean(slide.imageDataUrl && slide.imageDataUrl.startsWith('data:image/'));
    const maxContentBottom = slide.callout ? 4.82 : 5.28;
    const availH = Math.max(1.2, maxContentBottom - cursorY);

    if (hasImage && slide.bullets?.length) {
      // Split layout: bullets left, 16:9 canvas sketch right
      s.addShape('roundRect', {
        x: 0.6,
        y: cursorY,
        w: 4.15,
        h: availH,
        rectRadius: 0.08,
        fill: { color: isCover ? '1E293B' : surface },
        line: { color: isCover ? '334155' : 'E2E8F0', width: 1 },
      });
      const bulletRuns = slide.bullets.slice(0, 5).map((b) => ({
        text: b,
        options: { bullet: { indent: 12 }, paraSpaceAfter: 5 },
      }));
      s.addText(bulletRuns, {
        x: 0.78,
        y: cursorY + 0.14,
        w: 3.8,
        h: availH - 0.28,
        fontFace: bodyFont,
        fontSize: 10.5,
        color: isCover ? 'F1F5F9' : ink,
        valign: 'top',
      });

      const imgBoxH = Math.min(availH, 2.55);
      s.addShape('roundRect', {
        x: 4.95,
        y: cursorY,
        w: 4.45,
        h: imgBoxH,
        rectRadius: 0.08,
        fill: { color: 'FFFFFF' },
        line: { color: isCover ? '334155' : 'CBD5E1', width: 1 },
      });
      s.addImage({
        data: slide.imageDataUrl!,
        x: 5.02,
        y: cursorY + 0.06,
        w: 4.31,
        h: imgBoxH - 0.12,
        sizing: { type: 'contain', w: 4.31, h: imgBoxH - 0.12 },
      });
    } else if (hasImage) {
      // Full-focus 16:9 canvas capture layout
      const imgBoxH = Math.min(availH, 3.25);
      const imgBoxW = Math.min(8.8, imgBoxH * (16 / 9));
      const imgX = (10 - imgBoxW) / 2;
      s.addShape('roundRect', {
        x: imgX,
        y: cursorY,
        w: imgBoxW,
        h: imgBoxH,
        rectRadius: 0.08,
        fill: { color: 'FFFFFF' },
        line: { color: isCover ? '334155' : 'CBD5E1', width: 1 },
      });
      s.addImage({
        data: slide.imageDataUrl!,
        x: imgX + 0.06,
        y: cursorY + 0.06,
        w: imgBoxW - 0.12,
        h: imgBoxH - 0.12,
        sizing: { type: 'contain', w: imgBoxW - 0.12, h: imgBoxH - 0.12 },
      });
    } else if (slide.bullets?.length) {
      // Bullet points card
      const boxH = Math.max(1.2, 4.75 - cursorY);
      s.addShape('roundRect', {
        x: 0.6,
        y: cursorY,
        w: 8.8,
        h: boxH,
        rectRadius: 0.08,
        fill: { color: isCover ? '1E293B' : surface },
        line: { color: isCover ? '334155' : 'E2E8F0', width: 1 },
      });

      const bulletRuns = slide.bullets.slice(0, 6).map((b) => ({
        text: b,
        options: { bullet: { indent: 14 }, paraSpaceAfter: 6 },
      }));

      s.addText(bulletRuns, {
        x: 0.82,
        y: cursorY + 0.16,
        w: 8.36,
        h: boxH - 0.32,
        fontFace: bodyFont,
        fontSize: 11.5,
        color: isCover ? 'F1F5F9' : ink,
        valign: 'top',
      });
    }

    // Callout / Footer
    if (slide.callout) {
      s.addShape('rect', {
        x: 0.6,
        y: 4.92,
        w: 8.8,
        h: 0.42,
        fill: { color: isCover ? '0F172A' : 'EFF6FF' },
        line: { color: isCover ? '334155' : 'BFDBFE', width: 0.75 },
      });
      s.addText(slide.callout, {
        x: 0.76,
        y: 4.97,
        w: 8.48,
        h: 0.32,
        fontFace: bodyFont,
        fontSize: 9.5,
        italic: true,
        color: isCover ? '93C5FD' : '1E3A8A',
      });
    }

    // Slide page number footer
    s.addText(`${instance.customerName} · Slide ${idx + 1} of ${slides.length}`, {
      x: 0.6,
      y: 5.38,
      w: 8.8,
      h: 0.22,
      align: 'right',
      fontFace: bodyFont,
      fontSize: 8.5,
      color: isCover ? '94A3B8' : muted,
    });
  });

  const safeSlug = (instance.customerName || instance.title || 'Workshop')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 50);
  await pptx.writeFile({ fileName: `${safeSlug}_Executive_Summary.pptx` });
}
