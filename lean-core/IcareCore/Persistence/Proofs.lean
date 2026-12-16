import IcareCore.Persistence

namespace IcareCore.Persistence

/-- The Lean model is a read-only contract for the existing IndexedDB layout.
    These theorems make the current schema explicit; they do not upgrade it. -/
theorem store_set_is_exactly_existing_set :
    stores = [.projects, .turns, .settings] := by rfl

theorem no_database_upgrade_is_requested :
    databaseVersion = 1 := database_version_is_existing_v1

theorem turns_index_set_is_exactly_existing_set :
    indexes .turns = ["projectId"] := by rfl

end IcareCore.Persistence
