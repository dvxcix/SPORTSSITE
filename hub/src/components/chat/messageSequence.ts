type Bubble = {
  sender_id: string
  created_at: string
  reply_to_id?: string | null
  forwarded_from_id?: string | null
  is_deleted?: boolean | null
}

function continuous(first: Bubble | undefined, second: Bubble | undefined) {
  if (!first || !second || first.sender_id !== second.sender_id || first.is_deleted || second.is_deleted) return false
  if (second.reply_to_id || second.forwarded_from_id) return false
  const gap = Date.parse(second.created_at) - Date.parse(first.created_at)
  return gap >= 0 && gap <= 3 * 60 * 1000
}

export function messageSequence(messages: readonly Bubble[], index: number) {
  const follows = continuous(messages[index - 1], messages[index])
  const leads = continuous(messages[index], messages[index + 1])
  return follows ? (leads ? 'middle' : 'last') : (leads ? 'first' : 'single')
}
