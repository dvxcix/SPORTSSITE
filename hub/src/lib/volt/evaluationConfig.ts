export const voltEvaluationEnabled = () => process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_GIT_COMMIT_REF === 'codex/volt-efficient-research'
export const VOLT_EVAL_CASES = ['nba_moneyline', 'nfl_moneyline', 'nba_player', 'long_chat', 'long_chat_followup', 'nfl_research'] as const
export const VOLT_EVAL_MODES = ['baseline', 'opus', 'sonnet', 'haiku', 'database'] as const
export type VoltEvalCase = typeof VOLT_EVAL_CASES[number]
export type VoltEvalMode = typeof VOLT_EVAL_MODES[number]
