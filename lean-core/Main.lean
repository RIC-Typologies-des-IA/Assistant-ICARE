import Lean
import IcareCore.Workflow.Types

open Lean
open IcareCore.Workflow

def nodeContract (kind : NodeKind) : String × Json :=
  (nodeKindName kind,
    Json.mkObj [
      ("output", Json.str (dataTypeName (outputType kind))),
      ("inputs", toJson ((acceptedInputs kind).map dataTypeName))
    ])

def main : IO Unit := do
  let contracts := Json.mkObj [
    ("schemaVersion", toJson (1 : Nat)),
    ("nodes", Json.mkObj (NodeKind.all.map nodeContract))
  ]
  IO.println contracts.compress
