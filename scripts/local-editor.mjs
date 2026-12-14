// CPU-only, loopback-only inference. No publisher text is sent to a model API.
// Keep the large weights outside both the published tree and the rotating feed cache.
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash, randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, mkdtemp, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir, homedir, availableParallelism } from 'node:os';
import { setTimeout as pause } from 'node:timers/promises';

const run = promisify(execFile);
const model = 'https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/a06e946bb6b655725eafa393f4a9745d460374c9/Qwen3-4B-Instruct-2507-Q4_K_M.gguf';
const modelHash = '3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597';
const packages = {
  'linux-x64': ['ubuntu-x64', '425d18cff13b5a32599a911afd409d57711af236fe20dd3d8dadad9f9a27f305'],
  'darwin-arm64': ['macos-arm64', '509bb5a29ca48f5a7cc99385b59794d46b614166caa4992b787339ec4f812752'],
};

async function verified(path, expected) {
  const hash = createHash('sha256');
  try {
    for await (const chunk of createReadStream(path)) hash.update(chunk);
    return hash.digest('hex') === expected;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

async function download(path, url, expected) {
  if (await verified(path, expected)) return;
  const temp = path + '.' + randomBytes(8).toString('hex');
  await run('curl', ['--fail','--silent','--show-error','--location','--proto','=https',
    '--connect-timeout','12','--max-time','135','--retry','1','--retry-max-time','140',url,'-o',temp],
    { timeout: 155000 });
  if (!await verified(temp, expected)) throw new Error('Invalid SHA-256 for editorial dependency');
  await rename(temp, path);
}

export async function startEditor() {
  const depot = process.env.F1_MODEL_DIR || join(homedir(),'.cache','f1-editor');
  const [arch, hash] = packages[process.platform + '-' + process.arch] || [];
  if (!arch) throw new Error('Unsupported local inference platform');
  await mkdir(depot, {recursive:true});
  const archive = join(depot, 'runtime.tar.gz'), weights = join(depot, 'editor.gguf');
  await Promise.all([
    download(archive,'https://github.com/ggml-org/llama.cpp/releases/download/b9100/llama-b9100-bin-'+arch+'.tar.gz',hash),
    download(weights,model,modelHash)
  ]);
  const work = await mkdtemp(join(tmpdir(),'f1-editor-'));
  await run('tar', ['-xzf',archive,'-C',work]);
  const binary = join(work,'llama-b9100','llama-server');
  const key = randomBytes(24).toString('hex');
  const port = 20000 + randomBytes(2).readUInt16BE() % 24000;
  const base = 'http://127.0.0.1:' + port;
  const child = spawn(binary, ['-m',weights,'--host','127.0.0.1','--port',String(port),
    '--api-key',key,'--no-webui','--parallel','1','-c','4096','-t',String(Math.min(8,availableParallelism()))],
    { cwd:work, env:{PATH:process.env.PATH,HOME:work}, stdio:['ignore','ignore','pipe'] });
  let failure;
  child.on('error', e => {failure=e;});
  child.stderr.resume();
  const close = () => { if (child.exitCode === null) child.kill(); };
  const headers = {Authorization:'Bearer '+key,'Content-Type':'application/json'};
  for (let i=0; i<180; i++) {
    if (failure || child.exitCode !== null) throw failure || new Error('Local writer exited '+child.exitCode);
    const ready = await fetch(base+'/v1/models',{headers,signal:AbortSignal.timeout(800)}).catch(()=>null);
    if (ready?.ok) return {
      close,
      async generate(messages, schema, limit, timeout) {
        const response = await fetch(base+'/v1/chat/completions',{
          headers, method:'POST', signal:AbortSignal.timeout(timeout),
          body:JSON.stringify({ messages, temperature:.18, seed:37, max_tokens:limit,
            response_format:{type:'json_schema',json_schema:{name:'article',strict:true,schema}} })
        });
        if (!response.ok) throw new Error('Local writer HTTP '+response.status);
        const choice=(await response.json()).choices[0];
        if (choice.finish_reason !== 'stop') throw new Error('Incomplete draft');
        return JSON.parse(choice.message.content);
      }
    };
    await pause(250);
  }
  close();
  throw new Error('Local writer unavailable');
}
