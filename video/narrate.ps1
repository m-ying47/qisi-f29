param($folder)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Speech
$voice=New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
 $cn=$voice.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -eq 'zh-CN' } | Select-Object -First 1
 if (!$cn) {throw "Please install a zh-CN voice or use --silent"}
 $voice.SelectVoice($cn.VoiceInfo.Name)
 $voice.Rate=1
 $texts=Get-Content -LiteralPath (Join-Path $folder 'lines.json') -Encoding UTF8 -Raw | ConvertFrom-Json
 foreach($item in $texts) {
  $voice.SetOutputToWaveFile((Join-Path $folder ($item.id+'.wav')))
  $voice.Speak($item.text)
  $voice.SetOutputToNull()
 }
 Write-Output $voice.Voice.Name
} finally {$voice.Dispose()}
