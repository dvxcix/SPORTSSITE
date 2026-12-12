import type { ReactNode } from "react";
import type { AgentComposerSlots } from "./composition";
import type { AgentChatInputLabels } from "./studio-labels";

export type AgentChatInputStatus =
  | "ready"
  | "submitted"
  | "streaming"
  | "error";

/** An optional source toggle shown beside web search in the Credits toolbar. */
export type AgentChatCreditsSource = {
  /** Unique id reported when the source is toggled. */
  id: string;
  /** Name shown on the toggle and used as its accessible label. */
  label: string;
  /** Icon shown on the toggle. */
  icon: ReactNode;
};

export type AgentChatInputOption = {
  /** Unique id passed back when the option is picked. */
  id: string;
  /** Name shown in the menu and trigger. */
  label: string;
  /** Short helper line shown under the label in the menu. */
  description?: string;
  /** Icon shown beside the label. */
  icon?: ReactNode;
};

export type AgentChatSkill = AgentChatInputOption & {
  icon?: ReactNode;
};

export type AgentChatAgent = AgentChatInputOption & {
  icon?: ReactNode;
};

export type AgentChatAttachment = {
  /** Unique id used to preview or remove the attachment. */
  id: string;
  /** File name shown on the attachment chip. */
  name: string;
  /** MIME type, used to detect image attachments. */
  type?: string;
  /** File size in bytes. */
  size?: number;
  /** Original file object, used to build image previews. */
  file?: File;
  /** Remote URL for the file, used for image previews. */
  url?: string;
};

export type AgentChatQueuedMessage = {
  /** Unique id for the queued message. */
  id: string;
  /** Message text shown in the queue row. */
  text: string;
  /** Text for the steer button. Defaults to "Steer". */
  actionLabel?: string;
  /** Disables the row's steer, edit, and remove buttons when true. */
  disabled?: boolean;
};

export type AgentChatSubmitPayload = {
  /** Trimmed prompt text. */
  text: string;
  /** Id of the selected model. */
  model: string;
  /** Id of the selected reasoning level. */
  reasoning: string;
  /** Id of the selected speed mode. */
  speed: string;
  /** Id of the selected agent. */
  agent: string;
  /** Ids of skills inserted in the prompt. */
  skillIds: string[];
  /** Files attached at the time of sending. */
  attachments: AgentChatAttachment[];
};

export type AgentChatInputClassNames = {
  /** Classes merged onto the input card. */
  root?: string;
  /** Classes merged onto the text editor. */
  textarea?: string;
  /** Classes merged onto the toolbar row. */
  toolbar?: string;
  /** Classes merged onto the dropdown menus. */
  menu?: string;
};

export interface AgentChatInputProps {
  /** Override parts while retaining the original animated layout. */
  slots?: AgentComposerSlots;
  /** Compose the wired parts instead of using the default layout. */
  children?: ReactNode;
  /** Prompt text when controlled; the editor follows every change, so a parent can clear or insert text. */
  value?: string;
  /** Initial prompt text when uncontrolled. */
  defaultValue?: string;
  /** Called with the new text whenever the prompt changes. */
  onValueChange?: (value: string) => void;
  /** Called with the text and all selections when the user sends. */
  onSubmit?: (payload: AgentChatSubmitPayload) => void;
  /** Called when the user clicks stop during a response. */
  onStop?: () => void;
  /** Request state; submitted and streaming turn send into stop. */
  status?: AgentChatInputStatus;
  /** Hint text shown when the prompt is empty. */
  placeholder?: string;
  /** Blocks typing and sending when true. */
  disabled?: boolean;
  /** Focuses the editor on mount when true. */
  autoFocus?: boolean;
  /** Minimum visible text rows. */
  minRows?: number;
  /** Rows the editor grows to before it scrolls. */
  maxRows?: number;
  /** Sends on Enter and adds a new line on Shift+Enter when true. */
  submitOnEnter?: boolean;
  /** Clears the text and attachments after sending when true. */
  clearOnSubmit?: boolean;
  /** Models listed in the model menu. Defaults to sample models. */
  models?: readonly AgentChatInputOption[];
  /** Controlled selected model id. */
  model?: string;
  /** Initial model id when uncontrolled. Defaults to the first model. */
  defaultModel?: string;
  /** Called with the model id when the user picks a model. */
  onModelChange?: (model: string) => void;
  /** Reasoning levels listed in the model menu. */
  reasoningLevels?: readonly AgentChatInputOption[];
  /** Controlled selected reasoning level id. */
  reasoning?: string;
  /** Initial reasoning level id when uncontrolled. */
  defaultReasoning?: string;
  /** Called with the level id when the user picks a reasoning level. */
  onReasoningChange?: (reasoning: string) => void;
  /** Speed modes listed in the model menu. */
  speedModes?: readonly AgentChatInputOption[];
  /** Controlled selected speed mode id. */
  speed?: string;
  /** Initial speed mode id when uncontrolled. */
  defaultSpeed?: string;
  /** Called with the mode id when the user picks a speed. */
  onSpeedChange?: (speed: string) => void;
  /** Agents listed in the agent menu. Defaults to sample agents. */
  agents?: readonly AgentChatAgent[];
  /** Controlled selected agent id. */
  agent?: string;
  /** Initial agent id when uncontrolled. */
  defaultAgent?: string;
  /** Called with the agent id when the user picks an agent. */
  onAgentChange?: (agent: string) => void;
  /** Skills offered by the slash command menu. Defaults to sample skills. */
  skills?: readonly AgentChatSkill[];
  /** Controlled ids of skills inserted in the prompt. */
  skillIds?: readonly string[];
  /** Initial skill ids when uncontrolled. */
  defaultSkillIds?: readonly string[];
  /** Called with the skill ids when skills are added or removed. */
  onSkillIdsChange?: (skillIds: string[]) => void;
  /** Controlled list of attached files. */
  attachments?: readonly AgentChatAttachment[];
  /** Initial attachments when uncontrolled. */
  defaultAttachments?: readonly AgentChatAttachment[];
  /** Called with the full list when files are added or removed. */
  onAttachmentsChange?: (attachments: AgentChatAttachment[]) => void;
  /** Controlled messages waiting in the queue above the input. */
  queuedMessages?: readonly AgentChatQueuedMessage[];
  /** Initial queued messages when uncontrolled. */
  defaultQueuedMessages?: readonly AgentChatQueuedMessage[];
  /** Called with the remaining queue when a message is removed. */
  onQueuedMessagesChange?: (messages: AgentChatQueuedMessage[]) => void;
  /** Called with the message when its steer button is clicked; shows the button. */
  onQueuedMessageSteer?: (message: AgentChatQueuedMessage) => void;
  /** Called with the message before it is removed from the queue. */
  onQueuedMessageRemove?: (message: AgentChatQueuedMessage) => void;
  /** Called with the message when its edit button is clicked; shows the button. */
  onQueuedMessageEdit?: (message: AgentChatQueuedMessage) => void;
  /** Called when the user clicks the voice input button. */
  onVoiceClick?: () => void;
  /** Shows the attach button and enables file picking when true. */
  allowFileUpload?: boolean;
  /** File types the picker accepts, as an input accept string. */
  acceptedFileTypes?: string;
  className?: string;
  /** Extra classes for the card, editor, toolbar, and menus. */
  classNames?: AgentChatInputClassNames;
  /** Copy for menus, tooltips, and button names, merged over the English defaults. Use it to translate or rename the composer. */
  labels?: Partial<AgentChatInputLabels>;
}
