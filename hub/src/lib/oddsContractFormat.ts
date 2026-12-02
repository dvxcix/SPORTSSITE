/** A board displays one actual contract and outcome at a time. */
export type OddsFormat = "auto" | "milestone" | "over" | "under";
export type OddsContract = {
  contract: "milestone" | "over_under";
  side: "over" | "under";
};
export function oddsFormat(value: string | null): OddsFormat | null {
  // Older open tabs only label N+ columns. New clients explicitly request auto.
  if (value == null) return "milestone";
  return value === "auto"
    ? "auto"
    : value === "milestone" || value === "over" || value === "under"
      ? value
      : null;
}
export function oddsContract(
  format: OddsFormat,
  hasMilestones: boolean,
): OddsContract {
  return format === "milestone" || (format === "auto" && hasMilestones)
    ? { contract: "milestone", side: "over" }
    : { contract: "over_under", side: format === "under" ? "under" : "over" };
}
export function oddsLineLabel(line: number, contract: OddsContract): string {
  return contract.contract === "milestone"
    ? `${line}+`
    : `${contract.side === "under" ? "U" : "O"} ${line}`;
}
export function oddsContractResult(
  actual: number,
  line: number,
  selection: OddsContract,
): "Hit" | "Miss" | "Push" {
  if (selection.contract === "milestone")
    return actual >= line ? "Hit" : "Miss";
  if (actual === line) return "Push";
  return (selection.side === "under" ? actual < line : actual > line)
    ? "Hit"
    : "Miss";
}
