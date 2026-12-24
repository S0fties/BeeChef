param(
    [Parameter(Mandatory = $true)]
    [string]$OutFile,
    [int]$DurationSeconds = 240,
    [int]$IntervalSeconds = 2
)

$ErrorActionPreference = "SilentlyContinue"
$outDir = Split-Path -Parent $OutFile
if ($outDir -and -not (Test-Path $outDir)) {
    New-Item -ItemType Directory -Force -Path $outDir | Out-Null
}

"timestamp,container,cpu_perc,mem_usage,mem_perc,pg_active,pg_idle,pg_total" | Set-Content -Path $OutFile -Encoding UTF8

$deadline = (Get-Date).AddSeconds($DurationSeconds)
while ((Get-Date) -lt $deadline) {
    $ts = (Get-Date).ToString("o")

    $pgLine = docker exec beechef_perf_db psql -U beechef_perf -d beechef_perf_db -t -A -F "," -c "SELECT count(*) FILTER (WHERE state='active'), count(*) FILTER (WHERE state='idle'), count(*) FROM pg_stat_activity WHERE datname='beechef_perf_db';"
    $pgParts = @("0", "0", "0")
    if ($pgLine) {
        $split = $pgLine.Trim().Split(",")
        if ($split.Count -eq 3) {
            $pgParts = $split
        }
    }

    $statsLines = docker stats --no-stream --format "{{.Name}},{{.CPUPerc}},{{.MemUsage}},{{.MemPerc}}" beechef_perf_backend beechef_perf_db beechef_perf_web
    foreach ($line in $statsLines) {
        if ($line) {
            "$ts,$line,$($pgParts[0]),$($pgParts[1]),$($pgParts[2])" | Add-Content -Path $OutFile -Encoding UTF8
        }
    }

    Start-Sleep -Seconds $IntervalSeconds
}
