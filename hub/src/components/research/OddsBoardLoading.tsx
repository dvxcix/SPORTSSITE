import grid from './OddsMatrix.module.css'

/** One shared loading state, with no placeholder prices or player data. */
export function OddsBoardLoading({ checking = false }: { checking?: boolean }) {
  return <>
    <p className={grid.pending} role="status">{checking ? 'Checking pregame prices…' : 'Loading odds board…'}</p>
    <div className={grid.preview} aria-hidden="true">
      {[0, 1, 2].map(row => <span key={row}><i/><i/><i/><i/><i/></span>)}
    </div>
  </>
}
