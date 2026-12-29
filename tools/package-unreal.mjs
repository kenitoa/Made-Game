import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { engineRoot, prepare } from './unreal.mjs'

const project = resolve('Unreal/Astranoid.uproject')
const stage = resolve('Unreal/Saved/WebBuild')
const runtime = join(stage, 'Windows', 'Astranoid.exe')

function hasFile(path) {
  const file = statSync(path, { throwIfNoEntry: false })
  return file?.isFile() && file.size > 0
}

async function packageRuntime() {
  const location = engineRoot()
  if (!location) throw Error('UE 5.7 설치 경로를 확인하세요. 사용자 지정 위치는 UE_ROOT로 지정할 수 있습니다.')
  const root = resolve(location)
  const { Plugins } = JSON.parse(readFileSync(project, 'utf8'))
  if (!Plugins?.some(plugin => plugin.Name === 'PixelStreaming2' && plugin.Enabled)) {
    throw Error('Astranoid.uproject에서 PixelStreaming2를 활성화하세요.')
  }

  const binaries = join(root, 'Engine/Binaries')
  const uat = join(binaries, 'DotNET/AutomationTool/AutomationTool.dll')
  if (!hasFile(uat)) throw Error('UE AutomationTool을 찾을 수 없습니다. ' + uat)
  const sdk = join(binaries, 'ThirdParty/DotNet')
  const dotnet = readdirSync(sdk)
    .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))
    .map(version => join(sdk, version, 'win-x64/dotnet.exe'))
    .find(hasFile)
  if (!dotnet) throw Error('UE에 포함된 Windows x64 .NET SDK를 찾을 수 없습니다.')

  await prepare(root)
  // Stage directly into the server's runtime directory. Archiving would duplicate the build.
  const child = spawn(dotnet, [
    uat, '-NoCompile', '-NoP4', '-ScriptsForProject=' + project,
    'BuildCookRun', '-project=' + project, '-target=Astranoid', '-platform=Win64',
    '-clientconfig=Shipping', '-nocompileeditor', '-skipbuildeditor', '-ubtargs=-MaxParallelActions=4',
    '-build', '-cook', '-stage', '-package', '-stagingdirectory=' + stage,
    '-pak', '-iostore', '-compressed', '-nodebuginfo', '-unattended', '-utf8output',
  ], {
    env: { ...process.env, DOTNET_ROOT: dirname(dotnet) },
    stdio: 'inherit',
    windowsHide: true,
  })
  const [code, signal] = await once(child, 'close')
  if (code !== 0) throw Error('UE 패키징에 실패했습니다. 종료 상태 ' + (signal ?? code))
  if (!hasFile(runtime)) throw Error('패키징된 실행 파일을 찾을 수 없습니다. ' + runtime)
  const paks = join(stage, 'Windows/Astranoid/Content/Paks')
  if (!readdirSync(paks).some(name => name.endsWith('.ucas') && hasFile(join(paks, name)))) {
    throw Error('패키징된 게임 데이터를 찾을 수 없습니다. ' + paks)
  }
  console.log('웹 스트리밍 실행 파일 ' + runtime)
}

try {
  await packageRuntime()
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
