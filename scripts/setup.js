import {randomBytes} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
if(existsSync('.env')){console.log('.env already exists; not overwriting.');process.exit(0);}
const secret=randomBytes(48).toString('hex'),password=randomBytes(12).toString('base64url');
const raw=readFileSync('.env.example','utf8').replace(/^JWT_SECRET=.*$/m,'JWT_SECRET='+secret)
  .replace(/^ADMIN_EMAIL=.*$/m,'ADMIN_EMAIL=admin@local.test')
  .replace(/^ADMIN_PASSWORD=.*$/m,'ADMIN_PASSWORD='+password);
writeFileSync('.env',raw,{flag:'wx',mode:0o600});
console.log('Created local .env. Keep it private.');
console.log('Local admin: admin@local.test\nPassword: '+password);
console.log('Fan: create an account from the website.');
