import { existsSync, readFileSync, statSync, readdirSync, mkdirSync, copyFileSync, unlinkSync, writeFileSync, realpathSync, mkdtempSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { spawn } from 'node:child_process'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const project = resolve('Unreal/Astranoid.uproject')
const stage = resolve('Unreal/Intermediate/AstroBake')
const content = resolve('Unreal/Content/World')
const projectCode = resolve('Unreal/Source')
const bin = 'Engine/Binaries/Win64/UnrealEditor.exe'

export function engineRoot() {
  const candidates = [process.env.UE_ROOT, 'C:/Program Files/Epic Games/UE_5.7']
  const manifest = join(process.env.ProgramData || 'C:/ProgramData','Epic/UnrealEngineLauncher/LauncherInstalled.dat')
  if (existsSync(manifest)) {
    try {
      const apps = JSON.parse(readFileSync(manifest,'utf8').replace(/^\uFEFF/,'')).InstallationList
      candidates.push(apps.find(app => app.AppName === 'UE_5.7')?.InstallLocation)
    } catch {
      // The launcher can be rewriting its manifest during installation.
    }
  }
  return candidates.find(root => root && existsSync(join(root,bin)))
}

function execute(command, args) {
  return new Promise((resolveRun,reject) => {
    const child = spawn(command,args,{stdio:'inherit', windowsHide:true})
    child.once('error',reject)
    child.once('exit',code => code === 0 ? resolveRun() : reject(Error(command + ' exited ' + code)))
  })
}

function lastEdit(directory,pattern) {
  let latest = 0
  for (const path of readdirSync(directory,{recursive:true})) {
    if (pattern.test(path)) latest=Math.max(latest,statSync(join(directory,path)).mtimeMs)
  }
  return latest
}

function bakeFiles(directory) {
  return readdirSync(directory,{withFileTypes:true}).filter(file => file.isFile() &&
    /^([a-zA-Z0-9_]+\.mesh|Art_\w+\.bgra|Ground\.bin|Poses\.bin|Map\.json)$/.test(file.name))
}

function clearBake(directory=stage) {
  if (!existsSync(directory)) return
  if (realpathSync(directory)!==directory) throw Error('중간 폴더의 실제 경로가 일치하지 않습니다.')
  for (const file of bakeFiles(directory)) unlinkSync(join(directory,file.name))
}

// A user may have edited files after a standalone export. Only discard files
// byte-identical to a fresh export. Never touch .uasset files or save slots.
async function cleanExport() {
  if (!existsSync(stage) || !bakeFiles(stage).length) return
  if (realpathSync(stage)!==stage) throw Error('중간 폴더의 실제 경로가 일치하지 않습니다.')
  const check=mkdtempSync(join(realpathSync(tmpdir()),'astranoid-verify-'))
  let freed=0
  try {
    await execute(process.execPath,['tools/export-unreal.mjs',check])
    for (const {name} of bakeFiles(stage)) {
      const original=join(stage,name), expected=join(check,name)
      if (!existsSync(expected) || statSync(original).size!==statSync(expected).size) continue
      const generated=readFileSync(expected)
      if (!generated.equals(readFileSync(original))) continue
      unlinkSync(original)
      freed+=generated.length
    }
  } finally {
    clearBake(check)
    rmdirSync(check)
  }
  console.log('정리한 중간 데이터 '+freed+' bytes')
}

export async function prepare(root, progress = console.log, force = false) {
  if (!root) throw Error('UE 5.7 설치 경로를 확인하세요. 사용자 지정 위치는 UE_ROOT로 지정할 수 있습니다.')
  const dotnetDir=join(root,'Engine/Binaries/ThirdParty/DotNet')
  const dotnet=readdirSync(dotnetDir,{recursive:true}).filter(file => /win-x64[\\/]dotnet.exe$/i.test(file)).sort().at(-1)
  if (!dotnet) throw Error('UE에 포함된 .NET SDK를 찾을 수 없습니다.')
  const ubt=join(root,'Engine/Binaries/DotNET/UnrealBuildTool/UnrealBuildTool.dll')
  progress('compile')
  await execute(join(dotnetDir,dotnet),[ubt,'AstranoidEditor','Win64','Development','-Project='+project,'-WaitMutex','-NoHotReloadFromIDE','-MaxParallelActions=4'])
  const stamp=join(stage,'ready')
  if (!force && existsSync(stamp) &&
      ['M_Model','Art_Atlas','Deck','Venting'].every(name=>existsSync('Unreal/Content/Astro/'+name+'.uasset')) &&
      ['Ground.bin','Poses.bin','Map.json'].every(file=>existsSync(join(content,file))) &&
      statSync(stamp).mtimeMs >= Math.max(lastEdit(projectCode,/AstroBakeCommandlet\.(h|cpp)$/),
        lastEdit('src',/\.(ts|json)$/),lastEdit('public/art',/\.webp$/),statSync('tools/export-unreal.mjs').mtimeMs)) return
  progress('bake')
  if (existsSync(stamp)) unlinkSync(stamp)
  clearBake()
  try {
    await execute(process.execPath,['tools/export-unreal.mjs',stage])
    await execute(join(root,'Engine/Binaries/Win64/UnrealEditor-Cmd.exe'),[
      project,'-run=AstroBake','-unattended','-nop4','-nosplash','-stdout','-FullStdOutLogOutput','-AllowCommandletRendering'
    ])
    mkdirSync(content,{recursive:true})
    for (const file of ['Ground.bin','Poses.bin','Map.json']) copyFileSync(join(stage,file),join(content,file))
    writeFileSync(stamp,'5.7')
  } finally {
    clearBake()
  }
}

export function streamArgs(port=8888) {
  return ['-RenderOffscreen','-AudioMixer','-Unattended','-NoSplash',
    '-ForceRes','-ResX=1920','-ResY=1080','-PixelStreamingURL=ws://127.0.0.1:'+port,'-PixelStreamingEncoderCodec=H264']
}

export function run(root) {
  return spawn(join(root,bin),[project,'-game','-AstroLocal',...streamArgs()],
    {stdio:'inherit',windowsHide:true})
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv[2]==='--clean-export') await cleanExport()
    else await prepare(engineRoot(),console.log,true)
  } catch (error) {
    console.error(error.message)
    process.exitCode=1
  }
}
