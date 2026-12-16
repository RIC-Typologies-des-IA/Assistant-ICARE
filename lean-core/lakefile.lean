import Lake
open Lake DSL

package icareCore where
  version := v!"0.1.0"

lean_lib IcareCore

lean_exe icareContracts where
  root := `Main
