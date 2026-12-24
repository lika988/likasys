' LIKAsys - nis serverin e brendshem pa dritare konsolle.
' ShRun me stil 0 = dritare e fshehur. Nese porti 3000 eshte i zene
' (serveri tashme punon), instanca e re del me gabim ne heshtje.
Option Explicit
Dim sh, fso, dir
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = dir
On Error Resume Next
sh.Run """" & dir & "\node.exe"" """ & dir & "\server\src\index.js""", 0, False
