/** Every piece of Studio composer copy, so it can be translated. Strings with values are functions. */
export type AgentChatInputLabels = {
  /** Accessible name of the prompt editor. */
  editor: string;
  /** Button that opens the agent actions menu. */
  openActions: string;
  /** Actions menu item that opens the file picker. */
  addFiles: string;
  /** Actions menu toggle for plan mode. */
  planMode: string;
  /** Actions menu toggle for pursuing a goal. */
  pursueGoal: string;
  /** Actions submenu of things to create. */
  create: string;
  /** Items in the create submenu. */
  createOptions: readonly string[];
  /** Actions submenu of connected plugins. */
  plugins: string;
  /** Button that opens the agent picker. */
  selectAgent: string;
  /** Button that opens the model and reasoning menu. */
  changeModel: string;
  /** Heading of the reasoning options. */
  reasoning: string;
  /** Heading of the model options. */
  model: string;
  /** Submenu and heading of the speed options. */
  speed: string;
  /** Voice button tooltip and name. */
  voiceInput: string;
  /** Attach button name. */
  attachFiles: string;
  /** Send button tooltip and name. */
  sendMessage: string;
  /** Stop button tooltip and name while a response runs. */
  stopResponse: string;
  /** Send button tooltip and name while sending without a stop handler. */
  sendingPrompt: string;
  /** Name of an attachment's preview button. */
  previewAttachment: (name: string) => string;
  /** Name of an attachment's remove button. */
  removeAttachment: (name: string) => string;
  /** Title of the attachment preview when the file has no name. */
  attachmentPreview: string;
  /** Close button of the attachment preview. */
  closePreview: string;
  /** Steer button text, unless the message sets its own `actionLabel`. */
  steer: string;
  /** Steer button tooltip. */
  steerTooltip: string;
  /** Remove button tooltip. */
  removeTooltip: string;
  /** Edit button tooltip. */
  editTooltip: string;
  /** Name of a queued message's steer button, from the action word (its `actionLabel` or `steer`) and the message text. */
  steerMessage: (action: string, text: string) => string;
  /** Name of a queued message's remove button, from the message text. */
  removeMessage: (text: string) => string;
  /** Name of a queued message's edit button, from the message text. */
  editMessage: (text: string) => string;
};

export const DEFAULT_STUDIO_LABELS: AgentChatInputLabels = {
  editor: "Agent prompt",
  openActions: "Open agent actions",
  addFiles: "Add photos & files",
  planMode: "Plan mode",
  pursueGoal: "Pursue goal",
  create: "Create",
  createOptions: ["Component", "Block", "Template"],
  plugins: "Plugins",
  selectAgent: "Select agent",
  changeModel: "Change model and reasoning",
  reasoning: "Reasoning",
  model: "Model",
  speed: "Speed",
  voiceInput: "Voice input",
  attachFiles: "Attach files",
  sendMessage: "Send message",
  stopResponse: "Stop response",
  sendingPrompt: "Sending prompt",
  previewAttachment: (name) => `Preview ${name}`,
  removeAttachment: (name) => `Remove ${name}`,
  attachmentPreview: "Attachment preview",
  closePreview: "Close attachment preview",
  steer: "Steer",
  steerTooltip: "Steer queued message",
  removeTooltip: "Remove queued message",
  editTooltip: "Edit queued message",
  steerMessage: (action, text) => `${action} ${text}`,
  removeMessage: (text) => `Remove ${text}`,
  editMessage: (text) => `Edit ${text}`,
};
