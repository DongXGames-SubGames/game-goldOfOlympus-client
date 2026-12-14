import { generateRound, type Round, type Scenario } from './rules';
// Same local-demo boundary as the reference: results are generated independently
// of presentation; an external wallet is not read or written.
export interface RoundRequest { bet: number; rush: boolean; purchased: boolean; scenario?: Scenario }
export interface GameResultAdapter { requestRound(request: RoundRequest): Promise<Round> }
export class DemoAdapter implements GameResultAdapter {
  constructor(private fixtureSeed?:number){}
  async requestRound(request: RoundRequest): Promise<Round> {
    const values = new Uint32Array(1);
    crypto.getRandomValues(values);
    return generateRound(request.bet, this.fixtureSeed??values[0]!, request.scenario ?? 'random', request.purchased, request.rush);
  }
}
