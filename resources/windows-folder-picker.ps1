$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Windows.Forms
Add-Type -ReferencedAssemblies System.Windows.Forms -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;

public sealed class WizardWindow : IWin32Window {
  public IntPtr Handle { get; private set; }
  [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr window);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  private static extern int GetWindowText(IntPtr window, StringBuilder caption, int count);

  public static WizardWindow Active() {
    var handle = GetForegroundWindow();
    var caption = new StringBuilder(512);
    GetWindowText(handle, caption, caption.Capacity);
    return caption.ToString().Contains("Configurar Nexo") ? new WizardWindow { Handle = handle } : null;
  }

  public void RestoreFrom(IntPtr owner) {
    // Si el usuario cambió de aplicación, conservá su elección.
    if (GetForegroundWindow() == owner) SetForegroundWindow(Handle);
  }
}
'@
$browser = [WizardWindow]::Active()
# El diálogo bloquea solo su ventana intermedia, incluso si se cierra la sesión desde otra pestaña.
$owner = New-Object System.Windows.Forms.Form
$owner.ShowInTaskbar = $false
$owner.FormBorderStyle = 'None'
$owner.Opacity = 0
$owner.StartPosition = 'Manual'
$owner.Location = [System.Windows.Forms.Cursor]::Position
$owner.Size = [System.Drawing.Size]::new(1, 1)
$dialog = New-Object System.Windows.Forms.FolderBrowserDialog
$dialog.Description = 'Elegí la carpeta de repositorios'
$dialog.ShowNewFolderButton = $false
$dialog.SelectedPath = [Environment]::CurrentDirectory
try {
  if ($browser) { $owner.Show($browser) } else { $owner.Show() }
  $owner.Activate()
  if ($dialog.ShowDialog($owner) -eq 'OK') { [Console]::WriteLine($dialog.SelectedPath) }
} finally {
  if ($browser) { $browser.RestoreFrom($owner.Handle) }
  $dialog.Dispose()
  $owner.Dispose()
}
