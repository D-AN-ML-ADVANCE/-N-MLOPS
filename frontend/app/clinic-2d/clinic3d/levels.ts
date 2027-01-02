import {toWorld} from './sceneSpec';

export const core=toWorld(572,352);
export const elevation=(floor:number)=>floor===3?8.7:floor===2?5.35:0;
export const stops=[toWorld(572,426),toWorld(572,277),toWorld(697,529)];
export type LevelState={floor:number; near:number;zone:string;at:string};
