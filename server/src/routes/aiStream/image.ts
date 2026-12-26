import { Router } from 'express';
import { AI_CREDIT_WEIGHTS, visionWeight } from '../../lib/aiCreditWeights.js';
import { buildMockAnalysisResult, loadPhotosForAnalysis } from '../../lib/aiPhotoLoader.js';
import { buildReanalysisPrompt, buildReanalysisUserContent } from '../../lib/aiProviders.js';
import { countUploadedFiles, extractPhotoIds, extractUploadedFiles, parseCurrentItems, parseOptionalUserText, sanitizePreviousResult, validatePreviousResult } from '../../lib/aiRequestHelpers.js';
import { aiRouteHandler } from '../../lib/aiRouteHandler.js';
import { defaultAnalysisSystem, defaultAnalysisUserContent, runAnalysisStream } from '../../lib/aiStreamHandler.js';
import { config, isDemoUser } from '../../lib/config.js';
import { ValidationError } from '../../lib/httpErrors.js';
import { compareInventory, visionPrompt, visionSchema } from '../../lib/inventoryAnalysis.js';
import { aiRateLimiters } from '../../lib/rateLimiters.js';
import { memoryPhotoUpload } from '../../lib/uploadConfig.js';
import { demoConnectionLimiter } from '../../middleware/demoConnectionLimiter.js';
import { checkAiCredits, requireAiAccess, requirePlusOrAbove } from '../../middleware/requirePlan.js';
import { analyzeImageFields, demoAwareAnalyzeUpload, imageCountFromReq, sendMockJsonStream } from './helpers.js';

const router = Router();

// POST /api/ai/analyze-image/stream
router.post('/analyze-image/stream', demoConnectionLimiter, demoAwareAnalyzeUpload, ...aiRateLimiters, requirePlusOrAbove(), requireAiAccess(), checkAiCredits((req) => visionWeight(imageCountFromReq(req))), aiRouteHandler('stream analyze image', async (req, res) => {
  const allFiles = extractUploadedFiles(req);
  const userText = parseOptionalUserText(req.body?.userText);
  const currentItems = parseCurrentItems(req.body?.currentItems);
  if (config.aiMock) { await sendMockJsonStream(res, buildMockAnalysisResult()); return; }

  await runAnalysisStream({
    req,
    res,
    images: allFiles.map((f) => ({ buffer: f.buffer, mimeType: f.mimetype })),
    locationId: req.body?.locationId,
    userText,
    currentItems,
    buildSystem: defaultAnalysisSystem(isDemoUser(req)),
    buildUserContent: defaultAnalysisUserContent,
  });
}));

// POST /api/ai/analyze/stream — stream analysis of stored photos
router.post('/analyze/stream', ...aiRateLimiters, requirePlusOrAbove(), requireAiAccess(), checkAiCredits((req) => visionWeight(imageCountFromReq(req))), aiRouteHandler('stream analyze photo', async (req, res) => {
  const ids = extractPhotoIds(req.body);
  const userText = parseOptionalUserText(req.body?.userText);
  const currentItems = parseCurrentItems(req.body?.currentItems);
  if (config.aiMock) { await sendMockJsonStream(res, buildMockAnalysisResult()); return; }

  const loaded = await loadPhotosForAnalysis(ids, req.user!.id);
  if (!loaded) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Photo not found or access denied' });
    return;
  }

  await runAnalysisStream({
    req,
    res,
    images: loaded.images.map((img) => ({ buffer: img.buffer, mimeType: img.mimeType })),
    userText,
    currentItems,
    buildSystem: defaultAnalysisSystem(isDemoUser(req)),
    buildUserContent: defaultAnalysisUserContent,
  });
}));

// POST /api/ai/reanalyze/stream — stream reanalysis of stored photos with previous result context
router.post('/reanalyze/stream', ...aiRateLimiters, requirePlusOrAbove(), requireAiAccess(), checkAiCredits((req) => visionWeight(imageCountFromReq(req))), aiRouteHandler('stream reanalyze photo', async (req, res) => {
  const ids = extractPhotoIds(req.body);
  const safePrevious = sanitizePreviousResult(validatePreviousResult(req.body.previousResult));
  const userText = parseOptionalUserText(req.body?.userText);
  const currentItems = parseCurrentItems(req.body?.currentItems);

  if (config.aiMock) { await sendMockJsonStream(res, buildMockAnalysisResult()); return; }

  const loaded = await loadPhotosForAnalysis(ids, req.user!.id);
  if (!loaded) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Photo not found or access denied' });
    return;
  }

  await runAnalysisStream({
    req,
    res,
    images: loaded.images.map((img) => ({ buffer: img.buffer, mimeType: img.mimeType })),
    userText,
    currentItems,
    buildSystem: (settings) => buildReanalysisPrompt(settings.custom_prompt, isDemoUser(req)),
    buildUserContent: (args) => buildReanalysisUserContent(safePrevious, args.imageParts, args),
  });
}));

// POST /api/ai/reanalyze-image/stream — reanalyze uploaded photos with previous result context
router.post('/reanalyze-image/stream', memoryPhotoUpload.fields(analyzeImageFields), ...aiRateLimiters, requirePlusOrAbove(), requireAiAccess(), checkAiCredits((req) => visionWeight(imageCountFromReq(req))), aiRouteHandler('stream reanalyze image', async (req, res) => {
  const allFiles = extractUploadedFiles(req);

  const safePrevious = previousItems(req.body?.previousResult);
  const userText = parseOptionalUserText(req.body?.userText);
  const currentItems = parseCurrentItems(req.body?.currentItems);

  if (config.aiMock) { await sendMockJsonStream(res, buildMockAnalysisResult()); return; }

  await runAnalysisStream({
    req,
    res,
    images: allFiles.map((f) => ({ buffer: f.buffer, mimeType: f.mimetype })),
    locationId: req.body?.locationId,
    userText,
    currentItems,
    buildSystem: (settings) => buildReanalysisPrompt(settings.custom_prompt, isDemoUser(req)),
    buildUserContent: (args) => buildReanalysisUserContent(safePrevious, args.imageParts, args),
  });
}));

function previousItems(value: unknown, maxItems = 100) {
  let parsed: unknown;
  try {
    parsed = typeof value === 'string' ? JSON.parse(value) : value;
  } catch {
    throw new ValidationError('previousResult must be valid JSON');
  }
  return sanitizePreviousResult(validatePreviousResult(parsed), maxItems);
}

router.post('/inventory/stream', memoryPhotoUpload.fields(analyzeImageFields), ...aiRateLimiters, requirePlusOrAbove(), requireAiAccess(), checkAiCredits((req) => countUploadedFiles(req) ? visionWeight(countUploadedFiles(req)) : AI_CREDIT_WEIGHTS.quickText), aiRouteHandler('inventory comparison', async (req, res) => {
  const raw = req.body?.description ?? '';
  if (typeof raw !== 'string' || raw.length > 4000) throw new ValidationError('Invalid inventory description');
  const description = raw.trim();
  const files = countUploadedFiles(req) ? extractUploadedFiles(req) : [];
  if (!files.length && !description) throw new ValidationError('Describe changes or add a photo');
  const previous = previousItems(req.body?.previousResult, 500);
  if (config.aiMock) {
    await sendMockJsonStream(res, { coverage:'partial', observations: [] });
    return;
  }
  await runAnalysisStream({
    req, res, locationId: req.body?.locationId,
    images: files.map(f => ({ buffer: f.buffer, mimeType: f.mimetype })),
    schema: visionSchema,
    maxTokens: 8192,
    buildSystem: () => visionPrompt,
    buildUserContent: ({ imageParts }) => [...imageParts,{type:'text',text:'Identify visible contents and assess coverage.'}],
    respond: (response,model,options)=>compareInventory(response,model,options,previous.items,previous.name,description),
  });
}));

export default router;
