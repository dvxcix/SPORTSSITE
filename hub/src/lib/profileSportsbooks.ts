import { SPORTSBOOKS } from './sportsbooks'
export const PROFILE_SPORTSBOOKS: {key:string;label:string}[] = SPORTSBOOKS.map(({key,label}) => ({key,label}))
