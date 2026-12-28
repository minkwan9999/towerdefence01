param([string]$tag,[int]$sec=6)
# 시험용 크롬(포트로 구분)의 GPU 3D 사용률(%)을 잽니다. Windows 전용.
$p=(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -match [regex]::Escape($tag) -or $_.CommandLine -match '--type=gpu-process' })
$main=($p | Where-Object { $_.CommandLine -match [regex]::Escape($tag) -and $_.CommandLine -notmatch '--type=' }).ProcessId
$gid=($p | Where-Object { $_.CommandLine -match '--type=gpu-process' -and $_.ParentProcessId -eq $main }).ProcessId
function Read-Gpu { $v=0.0; $r=Get-CimInstance Win32_PerfRawData_GPUPerformanceCounters_GPUEngine -Filter "Name LIKE 'pid_${gid}_%engtype_3D'"; foreach($x in $r){ $v+=[double]$x.RunningTime }; ,@($v,[double](Get-Date).Ticks) }
$a=Read-Gpu; Start-Sleep $sec; $b=Read-Gpu
[math]::Round(100*($b[0]-$a[0])/($b[1]-$a[1]),1)
