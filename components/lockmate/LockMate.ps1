# LockMate Windows pilot 0.1. Use only on an authorised, unmanaged test PC or VM.
# Requires 64-bit Windows PowerShell 5.1, Windows 10/11 with AppLocker support.
# This tool never modifies existing configured policies, changes service startup type,
# starts on boot, or targets the administrator running it.
#Requires -Version 5.1
#Requires -RunAsAdministrator
[CmdletBinding()]
param(
    [ValidateSet('Preview','Audit','Enforce','Status','Restore')][string]$Action = 'Preview',
    [string]$PolicyFile,
    [string]$TargetUser
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
if (-not [Environment]::Is64BitProcess -or $PSVersionTable.PSEdition -ne 'Desktop') {
    throw 'Run in 64-bit Windows PowerShell 5.1, not PowerShell 7.'
}
Import-Module AppLocker -ErrorAction Stop
Import-Module Microsoft.PowerShell.LocalAccounts -ErrorAction Stop
$computer = Get-CimInstance -ClassName Win32_ComputerSystem
if ($computer.PartOfDomain -or $computer.DomainRole -ne 0) {
    throw 'LockMate pilot is only for unmanaged standalone Windows workstations.'
}
$os = Get-CimInstance Win32_OperatingSystem
if ([int]$os.ProductType -ne 1 -or [int]$os.BuildNumber -lt 19041) {
    throw 'A supported Windows 10 version 2004 or newer / Windows 11 workstation is required.'
}
$root = Join-Path $env:ProgramFiles 'Kypyn-LockMate-Pilot'
$before = Join-Path $root 'original.xml'
$owned = Join-Path $root 'installed.xml'
$planned = Join-Path $root 'planned.xml'
$meta = Join-Path $root 'state.json'
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Write-Text([string]$Path,[string]$Text) {
    [IO.File]::WriteAllText($Path,$Text,$utf8)
}
function Local-Xml { [string](Get-AppLockerPolicy -Local -Xml) }
function Rule-Count([string]$Xml) {
    ([xml]$Xml).SelectNodes('/AppLockerPolicy/RuleCollection/*[contains(local-name(),"Rule")]').Count
}
function Confirm-Empty([string]$Xml) {
    $doc = [xml]$Xml
    if (-not $doc.DocumentElement -or $doc.DocumentElement.Name -ne 'AppLockerPolicy') {
        throw 'Unable to inspect AppLocker policy safely.'
    }
    if ((Rule-Count $Xml) -ne 0 -or $doc.SelectNodes('/AppLockerPolicy/RuleCollection[@EnforcementMode!="NotConfigured"]').Count -ne 0) {
        throw 'Existing AppLocker configuration detected. Pilot will not replace or merge it.'
    }
}
function Assert-InternalPath([string]$Path) {
    if (Test-Path -LiteralPath $Path) {
        $item = Get-Item -LiteralPath $Path -Force
        if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Unexpected reparse point: $Path" }
    }
}
function Confirm-OwnPolicy {
    foreach ($p in @($root,$before,$owned,$planned,$meta)) { Assert-InternalPath $p }
    if (-not ((Test-Path -LiteralPath $before -PathType Leaf) -and (Test-Path -LiteralPath $owned -PathType Leaf))) {
        throw 'No complete LockMate policy state. Review the recovery guide; do not overwrite other policies.'
    }
    if ((Local-Xml) -cne [IO.File]::ReadAllText($owned)) {
        throw 'Local policy has changed since LockMate installed it. Restore only after administrator review.'
    }
}
function Get-AllowedTarget([string]$Name) {
    if ([string]::IsNullOrWhiteSpace($Name) -or $Name -match '[*?\[\]]') { throw 'Specify -TargetUser with a separate standard local username.' }
    $u = Get-LocalUser -Name $Name
    $me = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    if (-not $u.Enabled -or $u.SID.Value -eq $me -or $u.SID.Value -match '-(500|501|503|504)$') {
        throw 'Target must be an enabled, separate standard local account (not a built-in account).'
    }
    $admins = @(Get-LocalGroupMember -SID ([Security.Principal.SecurityIdentifier]'S-1-5-32-544'))
    if ($admins | Where-Object { $_.SID.Value -eq $u.SID.Value }) {
        throw 'The target must not be a local administrator.'
    }
    $u
}
function Read-AppPaths([string]$Path) {
    if (-not $Path -or -not (Test-Path -LiteralPath $Path -PathType Leaf)) { throw 'Supply an exported LockMate JSON policy via -PolicyFile.' }
    if ((Get-Item -LiteralPath $Path).Length -gt 65536) { throw 'Policy exceeds 64 KB.' }
    $d = Get-Content -LiteralPath $Path -Raw | ConvertFrom-Json
    if ($d.schema -ne 'kypyn.lockmate.windows.v1' -or $null -eq $d.apps) { throw 'Invalid LockMate policy schema.' }
    $entries = @($d.apps)
    if ($entries.Count -lt 1 -or $entries.Count -gt 30) { throw 'Select between 1 and 30 apps.' }
    $seen = @{}
    foreach ($entry in $entries) {
        $p = [string]$entry.path
        if ($p.Length -gt 260 -or $p -notmatch '^[A-Za-z]:\\[^<>:"/|?*%\[\]\x00-\x1f]+\.exe$' -or $p -match '\\(\.|\.\.)(\\|$)') { throw 'Only explicit absolute .exe file paths are permitted.' }
        $file = Get-Item -LiteralPath $p -Force
        if ($file.PSIsContainer -or $file.Extension -ine '.exe') { throw "Not a desktop executable: $p" }
        $full = $file.FullName
        if ($full.StartsWith($env:windir.TrimEnd('\')+'\',[StringComparison]::OrdinalIgnoreCase) -or $full.StartsWith($root+'\',[StringComparison]::OrdinalIgnoreCase) -or $full -match '\\WindowsApps\\') {
            throw "Protected Windows or LockMate path: $full"
        }
        $current = $file
        while ($null -ne $current) {
            if ($current.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Reparse point is not supported: $full" }
            if ($current -is [IO.FileInfo]) { $current = $current.Directory } else { $current = $current.Parent }
        }
        if ($seen.ContainsKey($full)) { throw "Duplicate path: $full" }
        $seen[$full] = $true
        $full
    }
}
function New-PilotPolicy($User,[string[]]$Paths) {
    [xml]$doc = '<AppLockerPolicy Version="1"><RuleCollection Type="Exe" EnforcementMode="Enabled"/><RuleCollection Type="Appx" EnforcementMode="Enabled"/></AppLockerPolicy>'
    $exe = $doc.SelectSingleNode('/AppLockerPolicy/RuleCollection[@Type="Exe"]')
    # On an initially empty policy, allow all EXEs except the exact selected hashes.
    $allow = $doc.CreateElement('FilePathRule')
    $allow.SetAttribute('Id',[guid]::NewGuid().ToString())
    $allow.SetAttribute('Name','LockMate pilot - preserve other executable access')
    $allow.SetAttribute('Description','Pilot baseline for previously unrestricted EXE collection')
    $allow.SetAttribute('UserOrGroupSid','S-1-1-0')
    $allow.SetAttribute('Action','Allow')
    $cond = $doc.CreateElement('Conditions'); $item = $doc.CreateElement('FilePathCondition'); $item.SetAttribute('Path','*')
    [void]$cond.AppendChild($item); [void]$allow.AppendChild($cond); [void]$exe.AppendChild($allow)
    # An EXE collection can otherwise affect packaged app access. Keep signed packaged apps allowed.
    $appx = $doc.SelectSingleNode('/AppLockerPolicy/RuleCollection[@Type="Appx"]')
    [xml]$appxAllow = '<FilePublisherRule Id="" Name="LockMate pilot - preserve signed packaged app access" Description="Pilot baseline" UserOrGroupSid="S-1-1-0" Action="Allow"><Conditions><FilePublisherCondition PublisherName="*" ProductName="*" BinaryName="*"><BinaryVersionRange LowSection="0.0.0.0" HighSection="*" /></FilePublisherCondition></Conditions></FilePublisherRule>'
    $appxAllow.DocumentElement.SetAttribute('Id',[guid]::NewGuid().ToString())
    [void]$appx.AppendChild($doc.ImportNode($appxAllow.DocumentElement,$true))
    foreach ($p in $Paths) {
        $info = Get-AppLockerFileInformation -Path $p
        [xml]$gen = New-AppLockerPolicy -FileInformation $info -RuleType Hash -User "$env:COMPUTERNAME\$($User.Name)" -Xml
        $rules = @($gen.SelectNodes('/AppLockerPolicy/RuleCollection[@Type="Exe"]/FileHashRule'))
        if ($rules.Count -ne 1) { throw "Unable to generate an exact hash rule for $p." }
        $rule = $doc.ImportNode($rules[0],$true)
        $rule.SetAttribute('Id',[guid]::NewGuid().ToString())
        $rule.SetAttribute('UserOrGroupSid',$User.SID.Value)
        $rule.SetAttribute('Action','Deny')
        [void]$exe.AppendChild($rule)
    }
    $doc.OuterXml
}
function Test-NewPolicy([string]$Xml,[string[]]$Paths,$User) {
    $tmp = Join-Path ([IO.Path]::GetTempPath()) ('lockmate-'+[guid]::NewGuid()+'.xml')
    try {
        Write-Text $tmp $Xml
        $test = @(Test-AppLockerPolicy -XmlPolicy $tmp -Path $Paths -User "$env:COMPUTERNAME\$($User.Name)")
        $test | Format-Table FilePath,PolicyDecision -AutoSize | Out-Host
        if ($test.Count -ne $Paths.Count -or @($test | Where-Object { $_.PolicyDecision.ToString() -ne 'Denied' }).Count) {
            throw 'The preview did not report explicit deny decisions for every requested executable.'
        }
    } finally { Remove-Item -LiteralPath $tmp -ErrorAction SilentlyContinue }
}
function Require-RunningService {
    if ((Get-Service AppIDSvc).Status -ne 'Running') {
        throw 'Application Identity (AppIDSvc) is not running. Review the guide and start it manually in an administrator session before continuing.'
    }
}
function Confirm-Consent([string]$Phrase) {
    if ((Read-Host "Authorised test device only. Type $Phrase to continue") -cne $Phrase) { throw 'Cancelled. No policy changed.' }
}
function Apply-Owned([string]$Xml,[string]$Mode) {
    Write-Text $planned $Xml
    try {
        Set-AppLockerPolicy -XmlPolicy $planned
        Write-Text $owned (Local-Xml)
        if ($Mode -eq 'Enforce' -and (Get-Service AppIDSvc).Status -ne 'Running') { throw 'Application Identity is not running.' }
        Write-Host "Local policy saved in $Mode mode. Verify on the target account; no remote status is asserted."
    } catch {
        Write-Warning "Policy update failed. Attempting original-policy recovery from $before."
        try { Set-AppLockerPolicy -XmlPolicy $before; Write-Text $owned (Local-Xml) }
        catch { Write-Warning 'Automatic restore failed. Follow the manual recovery guide immediately.' }
        throw
    }
}
switch ($Action) {
    'Status' {
        Assert-InternalPath $root
        Write-Host "Application Identity: $((Get-Service AppIDSvc).Status)"
        if (Test-Path -LiteralPath $owned) { Confirm-OwnPolicy; Write-Host 'LockMate-owned local policy is present.' }
        else { Write-Host 'No complete LockMate-owned policy found.' }
        [xml]$effective = Get-AppLockerPolicy -Effective -Xml
        $effective.SelectNodes('/AppLockerPolicy/RuleCollection') | Select-Object Type,EnforcementMode | Format-Table -AutoSize
        break
    }
    'Restore' {
        Confirm-OwnPolicy
        Confirm-Consent 'RESTORE'
        Confirm-OwnPolicy
        Set-AppLockerPolicy -XmlPolicy $before
        if ((Local-Xml) -cne [IO.File]::ReadAllText($before)) { throw "Restore could not be verified. Backup remains at $before." }
        Remove-Item -LiteralPath $before,$owned,$planned,$meta -ErrorAction SilentlyContinue
        Remove-Item -LiteralPath $root -ErrorAction SilentlyContinue
        Write-Host 'Original local policy restored. Test that apps open from the target account.'
        break
    }
    'Enforce' {
        Confirm-OwnPolicy
        Require-RunningService
        [xml]$doc = [IO.File]::ReadAllText($owned)
        if ($doc.SelectSingleNode('/AppLockerPolicy/RuleCollection[@Type="Exe"]').EnforcementMode -ne 'AuditOnly') { throw 'Run Audit first. An active audit policy is required.' }
        Write-Warning 'Review AppLocker event logs and verify normal Windows and packaged app access in the target account before enforcement.'
        Confirm-Consent 'ENFORCE'
        Confirm-OwnPolicy
        foreach ($collection in $doc.SelectNodes('/AppLockerPolicy/RuleCollection[@Type="Exe" or @Type="Appx"]')) { $collection.SetAttribute('EnforcementMode','Enabled') }
        Apply-Owned $doc.OuterXml 'Enforce'
        break
    }
    default {
        Assert-InternalPath $root
        if (Test-Path -LiteralPath $root) { throw "Existing LockMate state at $root. Review Status or Restore first." }
        $original = Local-Xml
        Confirm-Empty $original
        Confirm-Empty ([string](Get-AppLockerPolicy -Effective -Xml))
        $user = Get-AllowedTarget $TargetUser
        $paths = @(Read-AppPaths $PolicyFile)
        $xml = New-PilotPolicy $user $paths
        Test-NewPolicy $xml $paths $user
        if ($Action -eq 'Preview') { Write-Host 'Preview only. No policy or device settings changed.'; break }
        Require-RunningService
        Confirm-Consent 'AUDIT'
        if ((Local-Xml) -cne $original) { throw 'Local policy changed during preview; cancelled.' }
        Confirm-Empty ([string](Get-AppLockerPolicy -Effective -Xml))
        [xml]$doc = $xml
        foreach ($collection in $doc.SelectNodes('/AppLockerPolicy/RuleCollection')) { $collection.SetAttribute('EnforcementMode','AuditOnly') }
        # Program Files is admin-write protected. Refuse existing state rather than merging.
        [void](New-Item -Path $root -ItemType Directory)
        Write-Text $before $original
        Write-Text $meta (ConvertTo-Json @{user=$user.Name;sid=$user.SID.Value;created=(Get-Date).ToString('o')})
        Apply-Owned $doc.OuterXml 'Audit'
        break
    }
}
