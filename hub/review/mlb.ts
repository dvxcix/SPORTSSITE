/** Illustrative private-review data only. No production route imports this module.
 * Values demonstrate layout and are not historical results, odds or model output. */
import type { TodayGame } from '@slipsurge/core/mlbSchedule'
import type { GameMechanicsResult, MechanicsWindow } from '../src/lib/hrMechanics'
import type { Market } from '@slipsurge/core/allStarMarkets'
import { REVIEW_DATE } from './database'

// Matches the actual numeric identity already used by the local team fixture.
export const REVIEW_MLB_PLAYER_ID = 592450
export const reviewMlbPlayer = {
  mlb_id: REVIEW_MLB_PLAYER_ID, full_name: 'Aaron Judge', primary_position: 'RF',
  current_team_id: 147, current_team_abbr: 'NYY', bat_side: 'R', pitch_hand: 'R',
  height: '6\' 7"', weight: 282, birth_date: null, mlb_debut: null,
}
const lineup = { mlb_id: REVIEW_MLB_PLAYER_ID, name: reviewMlbPlayer.full_name, batting_order: 3, position: 'RF', bats: 'R', team: 'NYY', team_name: 'New York Yankees', projected: true }
export function reviewMlbGames(date = REVIEW_DATE): TodayGame[] {
  return [{gamePk:990001,gameKey:'BOS@NYY',homeTeam:'New York Yankees',awayTeam:'Boston Red Sox',homeAbbr:'NYY',awayAbbr:'BOS',homeTeamId:147,awayTeamId:111,
    homePitcher:null,awayPitcher:null,homeLineup:[lineup],awayLineup:[],homeCandidates:[lineup],awayCandidates:[],homeLineupConfirmed:false,awayLineupConfirmed:false,
    venueId:3313,venueName:'Yankee Stadium',status:'Scheduled',abstractStatus:'Preview',gameDate:date+'T23:00:00Z',awayScore:null,homeScore:null}]
}
export function reviewMlbPlayerData() {
  const batting={games_played:120,plate_appearances:510,at_bats:440,hits:132,home_runs:35,runs:90,rbi:89,avg:.3,obp:.41,slg:.61,ops:1.02}
  return {reviewOnly:true,illustrative:true,season:2030,player:reviewMlbPlayer,isBatter:true,isPitcher:false,
    seasonStats:{batting,pitching:null},careerStats:{batting:null,pitching:null},statcastSeason:{hitting:{},pitching:{}},
    pitchArsenal:{batter:[],pitcher:[]},form:{},splits:{},swingTake:{},battingStance:null,homeRuns:{hit:[],allowed:[]},leaguePools:{hitting:{},pitching:{}},fielding:[],baserunning:{}}
}
function reviewMechanics(date:string,window:MechanicsWindow):GameMechanicsResult {
  return {modelVersion:'illustrative-local-review',gameDate:date,gamePk:990001,gameKey:'BOS@NYY',window,lineupConfirmed:false,sourceThroughDate:null,
    calibration:{label:'Illustrative private fixture',swings:0,trajectoryContacts:0,transferMaeMph:0,carryMaeFeet:0,repository:'private-review',limitation:'Layout sample only; not a measured model output.'},
    players:[{playerId:REVIEW_MLB_PLAYER_ID,playerName:reviewMlbPlayer.full_name,team:'NYY',opponent:'BOS',position:'RF',bats:'R',battingOrder:3,pitcherId:null,pitcherName:null,pitcherHand:null,
      projected:true,lineupStatus:'projected',rank:1,scores:{overall:68,powerFormation:70,transferEfficiency:64,planeMatch:72,timing:66,trajectory:70,pitcherBreakdown:50,trend:62,confidence:50},
      metrics:{batSpeed:null,attackAngle:null,idealAttackRate:null,blastRate:null,squaredUpRate:null,onTimeRate:null,missDistance:null,exitVelocity:null,barrelRate:null,hardHitRate:null,pullAirRate:null,expectedExitVelocity:null,transferDelta:null,modeledCarry:null,recentHomeRuns:0,sourceComputedAt:null},
      pitcher:{battedBalls:0,hrRate:0,barrelRate:0,hardHitRate:0,flyBallRate:0,averageExitVelocity:null,pitchShapes:[]},reasons:['Illustrative plane and trajectory layout sample.'],cautions:['Private review fixture; no real ranking or source observations.']}]}
}
export function reviewAllStarData() {
  const roster={mlb_id:REVIEW_MLB_PLAYER_ID,name:reviewMlbPlayer.full_name,jersey:'99',position:'RF',bats:'R',throws:'R',teamId:147,teamName:'New York Yankees',league:'AL' as const}
  const markets:Market[]=(['fanduel','betmgm','caesars'] as const).map((book,index)=>({id:'review-allstar-'+book,book,section:'Illustrative local prices',title:'To Record a Hit',options:[{label:roster.name,playerName:roster.name,mlbId:roster.mlb_id,odds:-110-index*5}]}))
  return {reviewOnly:true,illustrative:true,gamePk:823443,venue:'Illustrative private All-Star fixture',gameDate:'2026-07-14T23:00:00Z',probablePitchers:{},rosters:{AL:[roster],NL:[]},
    statSplits:(['season','recent'] as const).map(win=>({mlb_id:roster.mlb_id,pitch_hand:'R',win,avg_bat_speed:75,hard_swing_rate:31,squared_up_per_swing:29,blast_per_swing:16,swing_length:8,attack_angle:12,ideal_attack_angle_rate:45,swing_tilt:30,exit_velocity_avg:94,launch_angle_avg:16,barrel_batted_rate:18,hard_hit_pct:54,pull_air_rate:24,fb_rate:35,xhr:30,hr_total:35})),
    timingSplits:[],pitcherSplits:[],batterPitchRecent:[],pitcherPitchRecent:[],markets}
}
export function reviewAllStarLive() {
  return {reviewOnly:true,illustrative:true,gameState:'Preview',players:{},firstPaResult:{},firstHrMlbId:null,innings:[],teamTotals:{awayRuns:0,homeRuns:0,awayHits:0,homeHits:0},scoreProgression:[],
    firstPitch:{top:null,bottom:null},playerStatus:{[REVIEW_MLB_PLAYER_ID]:'not_played'},currentBatterId:null,onDeckBatterId:null,currentPitcherId:null,pitchers:{},firstPaOutcome:{},firstInningPitcher:{top:null,bottom:null},
    teamTotalStrikeouts:{away:0,home:0},bothTeamsDouble:false,bothTeamsTriple:false,hrDistances:[],doublePlayRecorded:false,playerNames:{[REVIEW_MLB_PLAYER_ID]:reviewMlbPlayer.full_name}}
}
/** Called only after reviewHttp's read-only method gate, never by live handlers. */
export function reviewMlbData(path:string,query:URLSearchParams):unknown|undefined {
  const date=query.get('date')??REVIEW_DATE
  if(path==='/api/slate/games')return{reviewOnly:true,illustrative:true,games:reviewMlbGames(date).map(game=>({...game,locked:false}))}
  if(path==='/api/research/mechanics')return{...reviewMechanics(date,([1,3,5,10].includes(Number(query.get('window')))?Number(query.get('window')):5) as MechanicsWindow),reviewOnly:true,illustrative:true}
  if(path==='/api/dugout/data')return{reviewOnly:true,illustrative:true,date,games:reviewMlbGames(date),statSplits:[],timingSplits:[],pitcherSplits:[],fhrAvg:[],saAvg:[],communityPicks:[],openingSaRbi:[],hrFeed:[],nearHr:[]}
  if(path==='/api/odds-terminal')return{reviewOnly:true,illustrative:true,snapshots:[],sourceCount:0}
  if(path==='/api/players/'+REVIEW_MLB_PLAYER_ID)return reviewMlbPlayerData()
  if(/^\/api\/players\/\d+\/pitch-log$/.test(path))return{reviewOnly:true,illustrative:true,pitcherRows:[],batterRows:[],sprayRows:[]}
  if(path==='/api/players/'+REVIEW_MLB_PLAYER_ID+'/today')return{reviewOnly:true,illustrative:true,playingToday:false,context:null}
  if(path==='/api/allstar/data')return reviewAllStarData()
  if(path==='/api/allstar/live')return reviewAllStarLive()
}
