export function original(id:string):string[];
export function normalize(id:string,values:unknown):string[];
export function read(id:string):string[];
export function save(id:string,values:unknown):string[];
export function paintImage(id:string,values:unknown,image:HTMLImageElement,compact:boolean):Promise<HTMLImageElement|HTMLCanvasElement>;
