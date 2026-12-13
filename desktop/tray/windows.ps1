# Windows tray icon for Trailhead (a NotifyIcon from Windows Forms).
# Started by desktop/tray/windows.js. It talks over stdin/stdout, one line each:
#   out: "click <id>"            a menu entry was picked (left click on the icon = "click open")
#   in:  "status <text>"         set the first (disabled) menu line and the tooltip
#   in:  "enable <id> <0|1>"     enable or disable a menu entry
#   in:  "quit"                  remove the icon and exit (also when stdin closes)
param(
	[Parameter(Mandatory = $true)][string]$Icon,
	[Parameter(Mandatory = $true)][string]$Items
)

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$out = [Console]::Out
function Send([string]$line) {
	$out.WriteLine($line)
	$out.Flush()
}

$notify = New-Object System.Windows.Forms.NotifyIcon
$notify.Icon = New-Object System.Drawing.Icon($Icon)
$notify.Text = 'Trailhead'
$menu = New-Object System.Windows.Forms.ContextMenuStrip
$byId = @{}

# $Items is "id=Label;id=Label;-;..." where "-" is a separator.
foreach ($spec in $Items.Split(';')) {
	if ($spec -eq '-') {
		[void]$menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator))
		continue
	}
	$id, $label = $spec.Split('=', 2)
	$item = New-Object System.Windows.Forms.ToolStripMenuItem($label)
	$item.Tag = $id
	if ($id -eq 'status') { $item.Enabled = $false }
	$item.add_Click({ param($sender, $e) Send ('click ' + $sender.Tag) })
	[void]$menu.Items.Add($item)
	$byId[$id] = $item
}

$notify.ContextMenuStrip = $menu
$notify.add_MouseClick({
		param($sender, $e)
		if ($e.Button -eq [System.Windows.Forms.MouseButtons]::Left) { Send 'click open' }
	})
$notify.Visible = $true

# Read commands without blocking the UI thread: a StreamReader over the raw
# stdin stream (Console.In's ReadLineAsync blocks on Windows PowerShell 5.1).
$script:stdin = New-Object System.IO.StreamReader([Console]::OpenStandardInput())
$script:pending = $script:stdin.ReadLineAsync()

function Stop-Tray {
	$notify.Visible = $false
	$notify.Dispose()
	[System.Windows.Forms.Application]::Exit()
}

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 150
$timer.add_Tick({
		while ($script:pending.IsCompleted) {
			if ($script:pending.IsFaulted) { Stop-Tray; return }
			$line = $script:pending.Result
			if ($null -eq $line -or $line -eq 'quit') { Stop-Tray; return }
			$command, $rest = $line.Split(' ', 2)
			switch ($command) {
				'status' {
					if ($byId.ContainsKey('status')) { $byId['status'].Text = $rest }
					$tip = "Trailhead - $rest"
					if ($tip.Length -gt 63) { $tip = $tip.Substring(0, 63) }
					$notify.Text = $tip
				}
				'enable' {
					$id, $flag = $rest.Split(' ', 2)
					if ($byId.ContainsKey($id)) { $byId[$id].Enabled = ($flag -eq '1') }
				}
			}
			$script:pending = $script:stdin.ReadLineAsync()
		}
	})
$timer.Start()

[System.Windows.Forms.Application]::Run()
