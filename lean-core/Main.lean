import Lean
import IcareCore.Workflow.Types
import IcareCore.Persistence

open Lean
open IcareCore.Workflow
open IcareCore.Persistence

def nodeContract (kind : NodeKind) : String × Json :=
  (nodeKindName kind,
    Json.mkObj [
      ("output", Json.str (dataTypeName (outputType kind))),
      ("inputs", toJson ((acceptedInputs kind).map dataTypeName))
    ])

def storeContract (store : Store) : Json :=
  Json.mkObj [
    ("name", Json.str (storeName store)),
    ("keyPath", Json.str (keyPath store)),
    ("indexes", toJson (indexes store))
  ]

def main : IO Unit := do
  let contracts := Json.mkObj [
    ("schemaVersion", toJson (1 : Nat)),
    ("nodes", Json.mkObj (NodeKind.all.map nodeContract)),
    ("storage", Json.mkObj [
      ("name", Json.str databaseName),
      ("version", toJson databaseVersion),
      ("stores", Json.arr (stores.toArray.map storeContract))
    ])
  ]
  IO.println contracts.compress
