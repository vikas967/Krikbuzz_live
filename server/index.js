import 'dotenv/config';
import {createApp} from './app.js';
import { warmCommentaryBank } from "./commentary-bank.js";
const interval=Number(process.env.SIM_INTERVAL_MS||2000);
if(!Number.isInteger(interval)||interval<100||interval>3000)throw new Error('SIM_INTERVAL_MS must be 100–3000');
const service=createApp({dbPath:process.env.DATABASE_PATH||'./data/krikbuzz.sqlite',secret:process.env.JWT_SECRET,
  interval,simulate:process.env.SIM_ENABLED!=='false',adminEmail:process.env.ADMIN_EMAIL,adminPassword:process.env.ADMIN_PASSWORD});
const port=Number(process.env.PORT||3000), host=process.env.HOST||'127.0.0.1';
service.server.listen(port,host,()=>console.log('Krikbuzz Live running at http://'+host+':'+port));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>service.close().then(()=>process.exit(0)));
void warmCommentaryBank();
