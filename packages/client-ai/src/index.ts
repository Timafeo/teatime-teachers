export type ModelSelection = {
  provider: string;
  model: string;
  reasoningLevel?: string;
};

export type StreamEvent =
  | { type: "text"; delta: string }
  | { type: "image"; mimeType: string; dataUrl: string }
  | { type: "audio"; mimeType: string; dataUrl: string }
  | { type: "error"; message: string }
  | { type: "done" };

export type PageField = {
  id: string;
  label: string;
  value: string;
};

export type PageContext = {
  url: string;
  title: string;
  selection?: string;
  summary: string;
  fields: PageField[];
};

export { deriveLoginVerifier, deriveVaultSecret, randomSalt } from "./account-secret";
export { forgetVaultSecret, openApiKey, readRememberedVaultSecret, rememberVaultSecret, sealApiKey, VaultPasswordError } from "./vault";
export type { SealedKey } from "./vault";
export { capability, isLiveVoiceModel, modelHas, modelsWith, ollamaModelId, openAiCapabilities, openAiModelCard, preferredFileModel } from "./capabilities";
export {
  chooseModel,
  defaultPowerLevel,
  isPowerLevel,
  levelCovering,
  minimumLevel,
  modelAtLevel,
  openAiPowerLevel,
  openAiPowerRules,
  powerLevelLabel,
  powerLevels,
} from "./power-level";
export type { PowerLevel } from "./power-level";
export type { Capability, ModelCard } from "./capabilities";
export { chatNameInstruction, chatNameSchema, orchestratorInstruction, orchestratorJsonSchema, parseChatName, parseOrchestratorDecision } from "./orchestrate";
export { parseToolProposal, toolDesignInstruction, toolProposalSchema, toolReplyFormat } from "./tool-proposal";
export type { ToolFieldDraft, ToolProposal } from "./tool-proposal";
export type { OrchestratorPart, ParsedDecision, PartKind } from "./orchestrate";
export {
  completeOpenAiStructured,
  generateOpenAiFile,
  chooseOpenAiFiles,
  clipFileLabel,
  labelOpenAiFile,
  gradeOpenAiPapers,
  readOpenAiFiles,
  editOpenAiImage,
  editPrompt,
  generateOpenAiImage,
  listOpenAiModels,
  preferEditModel,
  seeOpenAiPictures,
  preferredChatModel,
  preferredImageModel,
  streamOpenAiChat,
  usefulChatModels,
  usefulImageModels,
} from "./openai";
export type { ChatContentPart, ChatTurn, GeneratedFile, GradedPapers } from "./openai";
