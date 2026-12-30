---- MODULE GridBlocks ----
EXTENDS Naturals, FiniteSets

CONSTANT MaxBlocks
Tokens == 1..MaxBlocks
Generations == 1..2
Phases == {"unused", "queued", "pending", "finished"}
Statuses == {"none", "loading", "ready", "error"}
Outcomes == {"valid", "invalid", "rejected"}

VARIABLES host, active, owner, used, blocks, staleEffect
vars == <<host, active, owner, used, blocks, staleEffect>>

PageCount(g) == IF g = 1 THEN 2 ELSE 1

Unused == [generation |-> 0, page |-> 0, phase |-> "unused",
           status |-> "none", payload |-> "none", aborted |-> FALSE]
Fresh(g, p) == [generation |-> g, page |-> p, phase |-> "queued",
                status |-> "loading", payload |-> "none", aborted |-> FALSE]

Init ==
  /\ host = 1
  /\ active = TRUE
  /\ owner = 0
  /\ used = 0
  /\ blocks = [t \in Tokens |-> Unused]
  /\ staleEffect = FALSE

Owns(t) ==
  /\ t = owner
  /\ active
  /\ blocks[t].generation = host
  /\ ~blocks[t].aborted

Cancel ==
  IF owner = 0 THEN blocks ELSE [blocks EXCEPT ![owner].aborted = TRUE]

Begin(g, p) ==
  /\ used < MaxBlocks
  /\ used' = used + 1
  /\ owner' = used + 1
  /\ blocks' = [Cancel EXCEPT ![used + 1] = Fresh(g, p)]

ReplacePolicy ==
  /\ active
  /\ host = 1
  /\ host' = 2
  /\ UNCHANGED <<active, owner, used, blocks, staleEffect>>

Render ==
  /\ active
  /\ IF owner = 0 THEN TRUE ELSE blocks[owner].generation # host
  /\ LET oldPage == IF owner = 0 THEN 0 ELSE blocks[owner].page
         page == IF oldPage < PageCount(host) THEN oldPage ELSE PageCount(host) - 1
     IN Begin(host, page)
  /\ UNCHANGED <<host, active, staleEffect>>

Disconnect ==
  /\ active
  /\ active' = FALSE
  /\ UNCHANGED <<host, owner, used, blocks, staleEffect>>

Dispose ==
  /\ ~active
  /\ owner # 0
  /\ owner' = 0
  /\ blocks' = Cancel
  /\ UNCHANGED <<host, active, used, staleEffect>>

Start(t) ==
  /\ t \in 1..used
  /\ blocks[t].phase = "queued"
  /\ IF Owns(t)
     THEN /\ blocks' = [blocks EXCEPT ![t].phase = "pending"]
          /\ staleEffect' = (staleEffect \/ ~Owns(t))
     ELSE /\ blocks' = [blocks EXCEPT ![t].phase = "finished"]
          /\ UNCHANGED staleEffect
  /\ UNCHANGED <<host, active, owner, used>>

Complete(t, outcome) ==
  /\ t \in 1..used
  /\ blocks[t].phase = "pending"
  /\ outcome \in Outcomes
  /\ IF Owns(t)
     THEN /\ blocks' = [blocks EXCEPT ![t].phase = "finished",
                 ![t].status = IF outcome = "valid" THEN "ready" ELSE "error",
                 ![t].payload = outcome]
          /\ staleEffect' = (staleEffect \/ ~Owns(t))
     ELSE /\ blocks' = [blocks EXCEPT ![t].phase = "finished"]
          /\ UNCHANGED staleEffect
  /\ UNCHANGED <<host, active, owner, used>>

Select(t, p) ==
  /\ t \in 1..used
  /\ p \in 0..(PageCount(blocks[t].generation) - 1)
  /\ p # blocks[t].page
  /\ Owns(t)
  /\ Begin(blocks[t].generation, p)
  /\ staleEffect' = (staleEffect \/ ~Owns(t))
  /\ UNCHANGED <<host, active>>

Retry(t) ==
  /\ t \in 1..used
  /\ blocks[t].status = "error"
  /\ Owns(t)
  /\ Begin(blocks[t].generation, blocks[t].page)
  /\ staleEffect' = (staleEffect \/ ~Owns(t))
  /\ UNCHANGED <<host, active>>

Next ==
  \/ ReplacePolicy
  \/ Render
  \/ Disconnect
  \/ Dispose
  \/ \E t \in Tokens: Start(t)
  \/ \E t \in Tokens, outcome \in Outcomes: Complete(t, outcome)
  \/ \E t \in Tokens, p \in 0..1: Select(t, p)
  \/ \E t \in Tokens: Retry(t)
  \/ UNCHANGED vars

Spec == Init /\ [][Next]_vars

TypeOK ==
  /\ host \in Generations
  /\ active \in BOOLEAN
  /\ owner \in 0..used
  /\ used \in 0..MaxBlocks
  /\ blocks \in [Tokens -> [generation: 0..2, page: 0..1, phase: Phases,
      status: Statuses, payload: Outcomes \cup {"none"}, aborted: BOOLEAN]]
  /\ staleEffect \in BOOLEAN

NoStaleEffect == ~staleEffect
OnlyValidReady == \A t \in Tokens: blocks[t].status = "ready" => blocks[t].payload = "valid"
OnlyOwnerUncancelled == \A t \in 1..used: t # owner => blocks[t].aborted
CurrentPageInBounds == owner = 0 \/ ~Owns(owner) \/ blocks[owner].page < PageCount(host)

====
