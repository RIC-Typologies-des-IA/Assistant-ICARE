---------------- MODULE ICAREConversationDeletion ----------------
EXTENDS Naturals, FiniteSets, TLC

CONSTANTS Nodes, RootNode, NodeA, NodeB, NodeC, NodeD, NodeE, NodeF, NoSelection

ParentEdges == {<<RootNode, NodeA>>, <<RootNode, NodeB>>, <<NodeA, NodeC>>, <<NodeA, NodeD>>, <<NodeC, NodeE>>, <<NodeB, NodeF>>}

ASSUME {RootNode, NodeA, NodeB, NodeC, NodeD, NodeE, NodeF} = Nodes
ASSUME NoSelection \notin Nodes

Children(node) ==
  {child \in Nodes : <<node, child>> \in ParentEdges}

RECURSIVE Reachable(_, _)
Reachable(frontier, seen) ==
  IF frontier = {}
  THEN seen
  ELSE
    LET next == (UNION {Children(node) : node \in frontier}) \ seen
    IN Reachable(next, seen \cup next)

Subtree(node) == Reachable({node}, {node})

VARIABLES alive, deleted, selected, lastDeletedNode
vars == <<alive, deleted, selected, lastDeletedNode>>

Init ==
  /\ alive = Nodes
  /\ deleted = {}
  /\ selected = NoSelection
  /\ lastDeletedNode = NoSelection

SelectNode(node) ==
  /\ node \in alive
  /\ selected' = node
  /\ UNCHANGED <<alive, deleted, lastDeletedNode>>

DeleteSelected ==
  /\ selected \in alive
  /\ alive' = alive \ Subtree(selected)
  /\ deleted' = deleted \cup Subtree(selected)
  /\ lastDeletedNode' = selected
  /\ selected' = NoSelection

Next ==
  \/ \E node \in Nodes : SelectNode(node)
  \/ DeleteSelected
  \/ UNCHANGED vars

Spec == Init /\ [][Next]_vars

TypeOK ==
  /\ alive \subseteq Nodes
  /\ deleted \subseteq Nodes
  /\ selected \in Nodes \cup {NoSelection}
  /\ lastDeletedNode \in Nodes \cup {NoSelection}

PartitionIsExact ==
  /\ alive \cap deleted = {}
  /\ alive \cup deleted = Nodes

SelectionAlwaysExists ==
  selected # NoSelection => selected \in alive

DeletedSubtreesAreComplete ==
  \A node \in deleted : Subtree(node) \subseteq deleted

LiveNodesKeepAllAncestors ==
  \A node \in alive :
    \A parent \in Nodes :
      <<parent, node>> \in ParentEdges => parent \in alive

TheSelectedNodeWasActuallyDeleted ==
  lastDeletedNode # NoSelection => lastDeletedNode \in deleted

ParentGraphIsAcyclic ==
  \A node \in Nodes : node \notin Reachable(Children(node), {})

THEOREM Spec => []TypeOK
THEOREM Spec => []PartitionIsExact
THEOREM Spec => []SelectionAlwaysExists
THEOREM Spec => []DeletedSubtreesAreComplete
THEOREM Spec => []LiveNodesKeepAllAncestors
THEOREM Spec => []TheSelectedNodeWasActuallyDeleted
THEOREM Spec => []ParentGraphIsAcyclic
============================================================