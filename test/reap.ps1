# kill stale vibeCube solver/test processes (node + python + py launcher).
# Only matches project paths, so it cannot touch unrelated processes.
Get-CimInstance Win32_Process -Filter "Name='node.exe' OR Name='python.exe' OR Name='py.exe'" |
  Where-Object { $_.CommandLine -match 'vibeCube|opencode[/\\]cube' } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue; 'killed ' + $_.ProcessId + ' (' + $_.Name + ')' }
