# Menjalankan backtest LEAN (QuantConnect) secara lokal.
# Pakai: powershell -ExecutionPolicy Bypass -File jalankan-lean.ps1
# Opsi:  -NoPause     tidak menunggu Enter (untuk otomasi / pengujian)

param([switch]$NoPause)

$workspace = Split-Path -Parent $MyInvocation.MyCommand.Path
$dotnet    = Join-Path $workspace '.dotnet\dotnet.exe'
$bin       = Join-Path $workspace 'Lean\Launcher\bin\Debug'
$dll       = Join-Path $bin 'QuantConnect.Lean.Launcher.dll'
$config    = Join-Path $bin 'config.json'

function Write-Step([string]$pesan) {
    Write-Host "==> $pesan" -ForegroundColor Cyan
}

function Write-Gagal([string]$pesan) {
    Write-Host "GAGAL: $pesan" -ForegroundColor Red
    if (-not $NoPause) {
        Write-Host "Tekan Enter untuk menutup..." -ForegroundColor DarkGray
        [void][Console]::ReadLine()
    }
    exit 1
}

Write-Step 'Memeriksa prasyarat...'

if (-not (Test-Path $dotnet)) {
    Write-Gagal ".NET SDK tidak ditemukan di '$dotnet'."
}

if (-not (Test-Path $dll)) {
    Write-Gagal "Launcher belum di-build. Jalankan dulu:
    cd '$workspace\Lean'
    & '$dotnet' build QuantConnect.Lean.sln -c Debug"
}

if (-not (Test-Path $config)) {
    Write-Gagal "config.json tidak ditemukan di '$bin'."
}

Write-Step 'Menjalankan backtest (mode sesuai config.json)...'
Write-Host "Folder kerja : $bin" -ForegroundColor DarkGray
Write-Host "Algoritma    : C# / BasicTemplateFrameworkAlgorithm (default)" -ForegroundColor DarkGray
Write-Host ''

Set-Location $bin
& $dotnet QuantConnect.Lean.Launcher.dll
$kode = $LASTEXITCODE

Write-Host ''
if ($kode -eq 0) {
    Write-Step 'Backtest selesai. Hasil tersimpan di:'
    Write-Host "  $bin" -ForegroundColor Green
    Get-ChildItem $bin -File -Filter 'BasicTemplateFrameworkAlgorithm*' |
        Sort-Object Name |
        ForEach-Object { Write-Host ("    {0} ({1:N0} bytes)" -f $_.Name, $_.Length) -ForegroundColor DarkGray }

    $summary = Join-Path $bin 'BasicTemplateFrameworkAlgorithm-summary.json'
    if (Test-Path $summary) {
        Write-Host ''
        Write-Step 'Ringkasan statistik:'
        try {
            $data = Get-Content $summary -Raw | ConvertFrom-Json
            $data.statistics.PSObject.Properties |
                Where-Object { $_.Name -match 'End Equity|Net Profit|Drawdown|Sharpe Ratio|Total Orders|Total Fees' } |
                ForEach-Object { Write-Host ("    {0}: {1}" -f $_.Name, $_.Value) -ForegroundColor White }
        } catch {
            Write-Host '  (gagal membaca summary.json)' -ForegroundColor Yellow
        }
    }
} else {
    Write-Host "GAGAL: proses keluar dengan kode $kode. Periksa log.txt di folder tersebut." -ForegroundColor Red
}

if (-not $NoPause) {
    Write-Host ''
    Write-Host 'Tekan Enter untuk menutup...' -ForegroundColor DarkGray
    [void][Console]::ReadLine()
}

exit $kode
