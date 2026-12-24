# Feature Specification: Public School Passthrough

**Feature Branch**: `013-school-public-share`

**Created**: 2026-12-24

**Status**: Draft

**Input**: User description: "great. now we have a bigger challenge. we want the local deployment to be visibly accessible on the domain: school.teatimeteachers.com/[school name] so in this case, if a user went to school.teatimeteachers.com/riss they would be served the direct access to the local deployment (not being re-served or interpretted and visually re-displayed. just a raw passthrough of the traffic, encrypted end to end, so that the central teatimeteachers cloud site actually cannot capture any meaninful data. The user is essentially getting access to the local deployment, and the local deployment is essentially getting public display via this system. perhaps it's called a reverse proxy? or maybe something similar, along those lines. Basically, we only want this to be attached to the local deployment that has already checked in and confirmed it is healthy, and we can then allow the admin to assign a name like \"RISS\" to it, and share that deployment on that link. In the future we will migrate the shared deployment away from the teatimeteachers.com site and onto a secondary site so cross site cookies won't be an issue. but for now, this is testing and getting the early implementation up and running."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Share a healthy local school under a public name (Priority: P1)

A Teatime administrator opens the public Teatime Teachers site and looks at the local installations that have already checked in. One school copy is recently in contact and healthy. The administrator assigns that installation a public school name, such as RISS. The administrator then has a shareable address of the form `school.teatimeteachers.com/riss`. An installation that has never checked in, or that is not currently healthy, cannot be given a public name.

**Why this priority**: Public sharing is only safe to offer after the school copy has already proved it is alive. Naming is how the administrator chooses the address people will use.

**Independent Test**: With one local installation recently reporting as healthy, assign the name RISS and confirm the shareable address is shown. Try the same assignment for an installation that has not checked in, and for one that is not healthy, and confirm both are refused.

**Acceptance Scenarios**:

1. **Given** a local installation has recently checked in and is healthy, **When** a Teatime administrator assigns it the public name RISS, **Then** the installation is shared at `school.teatimeteachers.com/riss` and the administrator can copy that address.
2. **Given** a local installation has not checked in, or its latest accepted report is not healthy, **When** an administrator tries to assign a public name, **Then** the name is not assigned and the public address is not opened.
3. **Given** a visitor is not a signed-in Teatime administrator, **When** they try to assign or change a public school name, **Then** they are refused and no sharing change is made.
4. **Given** the public name RISS is already assigned to one installation, **When** an administrator tries to assign RISS to a different installation, **Then** the second assignment is refused.
5. **Given** an administrator types the name RISS, **When** the name is accepted, **Then** the public path uses a stable lowercase form of that name, so `riss` and `RISS` mean the same school.

---

### User Story 2 - Open the local school through the public address (Priority: P1)

A person who has the shared address opens `school.teatimeteachers.com/riss` in a browser. They reach the school's own local Teatime Teachers copy. The pages, sign-in, and later actions are the local school's, not a rebuilt copy shown by the central site. The person can sign in and use the school copy as they would if they were talking to that school installation directly. For this testing release, the visit is protected in transit, and the central Teatime Teachers site does not keep the school's classroom contents, passwords, keys, or other school records. Complete unreadability of that visit by the central site is a later privacy step, not part of this first test.

**Why this priority**: The point of the feature is public access to the real local deployment. If the central site re-displays or stores the school session, the school copy is no longer the place the person is using.

**Independent Test**: After RISS is shared, open `school.teatimeteachers.com/riss` from a network outside the school, sign in with a school account that exists only on the local copy, and complete one ordinary signed-in action. Confirm the local copy recorded that use, that the visitor stayed on the shared public address, and that the central site did not keep the password, the page contents, or other school records from the visit.

**Acceptance Scenarios**:

1. **Given** RISS is shared and the local installation is healthy, **When** a person opens `school.teatimeteachers.com/riss`, **Then** they receive the local school's own pages and can continue into the local school's own sign-in and later pages under that same public address.
2. **Given** a person is using the shared address, **When** they sign in or use a classroom tool, **Then** that work happens on the local school installation, and the central site does not present a separately rebuilt version of those pages.
3. **Given** a person uses the shared address, **When** the visit is finished, **Then** the central site has not stored the person's password, personal key, school key, student work, chat text, or other school records from that visit.
4. **Given** the shared address is in use, **When** a teacher on the school network opens the existing local address, **Then** local use still works as it did before sharing.
5. **Given** a person opens a path under the shared name, such as a later page of the same school copy, **When** the local installation answers, **Then** the person stays on the shared public address and is not sent to the school's private local address.

---

### User Story 3 - Stop public access when the school copy is no longer healthy (Priority: P1)

The shared school copy stops reporting, becomes unhealthy, or is taken offline. A person who opens the public address does not reach a stale or broken school session as if it were still available. The administrator can see that the public name is assigned but not currently serving. When the same installation is healthy and recently in contact again, the same public name starts serving again without a new name assignment.

**Why this priority**: Sharing is attached to a live, healthy check-in. A public address that keeps answering after the school copy has failed would hide the real state of the school machine.

**Independent Test**: Share RISS, confirm the public address works, then stop the local application or interrupt its reports. Confirm the public address no longer serves the school copy. Restore health and recent contact, and confirm the same address serves the school copy again.

**Acceptance Scenarios**:

1. **Given** RISS is shared, **When** the installation has no recent contact or its latest accepted report is not healthy, **Then** `school.teatimeteachers.com/riss` does not serve the school copy and the visitor is told the school is not available.
2. **Given** public serving has stopped because the installation was unhealthy or silent, **When** the same installation is healthy and recently in contact again, **Then** the same public name serves the school copy again.
3. **Given** an administrator looks at the shared installation, **When** public serving is paused for health or contact, **Then** the administrator can see the assigned name and that the public address is not currently serving.
4. **Given** a public name has never been assigned, **When** a person opens `school.teatimeteachers.com/riss`, **Then** they do not reach any local installation.

---

### User Story 4 - Change or withdraw a public school name (Priority: P2)

The administrator can withdraw a public name so the old address stops serving that school. The administrator can also replace the name, which retires the old address and publishes the new one. Withdrawing or renaming does not change the school's local data, local address, or installation identity.

**Why this priority**: Early testing will need a way to undo a mistaken name. The first shareable address is the essential slice; rename and withdraw can follow immediately after.

**Independent Test**: Share RISS, confirm the address works, withdraw the name, and confirm the address no longer serves the school. Assign a new name and confirm only the new address serves that installation.

**Acceptance Scenarios**:

1. **Given** RISS is shared, **When** a Teatime administrator withdraws the public name, **Then** `school.teatimeteachers.com/riss` no longer serves that installation.
2. **Given** RISS is shared, **When** a Teatime administrator changes the public name to another unused valid name, **Then** the new address serves the installation and the old address does not.
3. **Given** a public name is withdrawn or changed, **When** teachers use the school's local address, **Then** local sign-in and school data are unchanged.
4. **Given** a visitor is not a signed-in Teatime administrator, **When** they try to withdraw or change a public name, **Then** they are refused.

---

### Edge Cases

- What happens when someone opens `school.teatimeteachers.com` with no school name? No local installation is served. The visitor is told that a school name is required.
- What happens when the school name contains spaces, slashes, or other characters that cannot sit safely in a public path? The name is refused, and the administrator is told which names are allowed.
- What happens when two people use the same shared school address at the same time? Each person reaches the same local installation, and one person's sign-in does not become the other person's sign-in.
- What happens when the local school copy is healthy on the school network but cannot keep the public path open? The public address does not serve the school copy, and the administrator can see that public serving is not available.
- What happens when a visitor tries to use the shared address to reach the central Teatime Teachers administration pages? Those central pages are not served under the school path.
- What happens when the central public site itself is unavailable? The shared school address cannot be reached through that public path. Local school-network use continues.
- What happens when a teacher uses a personal key on the shared school copy? The key stays in that teacher's browser for the school copy. This testing release must not store that key on the central site. Later work will also keep the central site from being able to read it in transit.
- What happens when this early public address shares a parent site with the central Teatime Teachers site? This testing release may do that. A later move to a separate site is expected so school visits and central-site visits do not share browser cookies. That later move is not part of this feature.
- What happens when someone asks whether the central site can read a shared school visit during this test? The visit is protected from outsiders in transit, and the central site must not keep the contents. The central forwarding path may still be able to read that traffic while carrying it. Complete end-to-end unreadability is later work.
- What happens when an installation is healthy at the moment a name is assigned, then fails a minute later? Public serving stops until the installation is healthy and recently in contact again. The assigned name remains.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: A Teatime administrator MUST be able to assign a public school name to a local installation that has already checked in and is currently healthy.
- **FR-002**: The product MUST refuse to assign a public school name to an installation that has not checked in, has no recent contact, or is not currently healthy.
- **FR-003**: Each public school name MUST be unique. The product MUST refuse a name that is already assigned to another installation.
- **FR-004**: A public school name MUST be usable as one path segment. Names MUST be compared without regard to letter case, and the public address MUST use one stable lowercase form.
- **FR-005**: After a name is assigned, the shared installation MUST be reachable at `school.teatimeteachers.com/` followed by that name.
- **FR-006**: Opening a shared school address MUST give the visitor direct use of that local installation. The central site MUST NOT rebuild, reinterpret, or visually re-display the school's pages as its own pages.
- **FR-007**: Traffic on a shared school address MUST be protected in transit so that outsiders cannot read the visit. For this testing release, the central forwarding path MAY still be able to read school visit contents while carrying them. Complete unreadability of those contents by the central site is out of scope for this feature and MUST be added later.
- **FR-008**: The central Teatime Teachers site MUST NOT store passwords, personal keys, school keys, student work, chat text, or other school records from a shared-school visit.
- **FR-009**: A visitor using a shared school address MUST remain on that public address for later pages of the same school copy. The visitor MUST NOT be required to open the school's private local address.
- **FR-010**: The local installation's own sign-in MUST remain the sign-in for the shared school copy. This feature MUST NOT add a second central sign-in in front of the school copy.
- **FR-011**: Public serving MUST be attached only while the named installation is healthy and recently in contact. If that condition fails, the public address MUST stop serving the school copy and MUST tell the visitor the school is not available.
- **FR-012**: When the same named installation is healthy and recently in contact again, the existing public name MUST serve that installation again without a new assignment.
- **FR-013**: A Teatime administrator MUST be able to withdraw a public school name. After withdrawal, the old public address MUST NOT serve that installation.
- **FR-014**: A Teatime administrator MUST be able to replace a public school name with another unused valid name. After replacement, the new address MUST serve the installation and the old address MUST NOT.
- **FR-015**: Assigning, changing, or withdrawing a public name MUST NOT change the installation's local address, local school data, or installation identity.
- **FR-016**: Only a signed-in Teatime administrator MUST be able to assign, change, or withdraw a public school name. Signed-out visitors, ordinary teachers, and school managers MUST be refused.
- **FR-017**: The administrator MUST be able to see, for each installation, whether a public name is assigned, what the shareable address is, and whether that address is currently serving.
- **FR-018**: A request for an unknown school name, or for `school.teatimeteachers.com` with no school name, MUST NOT serve any local installation.
- **FR-019**: Sharing a school copy MUST NOT make the school's private local address reachable from the public internet. Public visitors MUST use the shared public address.
- **FR-020**: Ordinary local-network use of the school installation MUST continue after a public name is assigned, including when the public path is unavailable.
- **FR-021**: The central Teatime Teachers site MUST continue to operate for its existing visitors. Shared school paths MUST NOT serve the central site's own administration or teacher pages.
- **FR-022**: This feature MUST NOT add central storage of school application data, remote administration of school accounts or records, or remote command execution on the school machine.
- **FR-023**: This testing release MAY publish shared school addresses on a Teatime Teachers hostname. Moving those addresses to a separate site so browser cookies are not shared with the central site is out of scope for this feature.
- **FR-024**: This testing release MUST keep the public path form `school.teatimeteachers.com/` followed by the school name. A later privacy release MAY change the public address form if that is required for complete unreadability by the central site.

### Key Entities

- **Local installation**: A school-hosted copy that already checks in with the central site and reports health. Public sharing can attach only to such a copy.
- **Public school name**: The administrator-chosen name for one installation, such as RISS. It becomes the path people open, in a stable lowercase form such as `riss`.
- **Shared school address**: The public address formed from `school.teatimeteachers.com` and the public school name.
- **Public serving state**: Whether the assigned name is currently allowed to carry visitors to the local installation. It depends on recent contact and current health.
- **Shared visit**: One person's use of a shared school address. The local installation holds the school session. For this testing release, the central site must not keep the contents of that visit. Later work will also keep the central site from being able to read those contents.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A Teatime administrator can assign a public name to a healthy, recently checked-in installation and copy the shareable address in under 2 minutes.
- **SC-002**: After a name is assigned, a person outside the school network can open the shared address, reach the local school's own sign-in, and complete one ordinary signed-in action on the first attempt.
- **SC-003**: In a witnessed test, the pages and actions at the shared address match the local installation, the visit is protected from outsiders in transit, and the central site has not kept the visitor's password or the school records from that visit.
- **SC-004**: An installation that has not checked in, or that is not healthy, cannot be given a public name. The refused attempt takes effect immediately, with no public address opened.
- **SC-005**: After a shared installation becomes unhealthy or silent, a visitor opening the shared address is told the school is not available within 5 minutes, and does not receive the school copy.
- **SC-006**: After that same installation is healthy and recently in contact again, the original shared address serves the school copy again without the administrator assigning the name a second time.
- **SC-007**: Teachers on the school network can still open the local address and sign in after the public name is assigned.
- **SC-008**: A signed-out visitor, an ordinary teacher, and a school manager each fail to assign, change, or withdraw a public school name.
- **SC-009**: Withdrawing a public name stops that address from serving the school copy, and the school's local data and local sign-in remain available on the school network.
- **SC-010**: The current central Teatime Teachers site remains usable for its existing visitors after this feature is added.
- **SC-011**: This feature is complete for testing only after one healthy checked-in installation has been named, opened from outside the school through the shared address, used for a real local sign-in, paused when health or contact failed, and restored on the same address when health and contact returned.

## Assumptions

- This feature is the later public-access step that the unattended local deployment deliberately left out. Status check-in and health reporting already exist and remain the gate for sharing.
- The first shared school in testing is the installation that already checks in from the school machine. The naming design still allows more than one installation later, each with its own unique public name.
- Anyone who has the shared address may open it. The local school's own sign-in still decides who can use school accounts and school tools. A separate invitation list is out of scope for this testing release.
- Public names are short labels such as `riss`. Allowed names use letters, numbers, and hyphens, start and end with a letter or number, and are at most 40 characters. Other characters are refused.
- Recent contact and health use the same meaning already shown on the administrator installation view: a report inside the missed-report window, and an application reported healthy.
- `school.teatimeteachers.com` will be pointed at the existing public deployment for this testing release. The current central site address may remain the administrator's place for assigning names.
- The school machine can keep an outbound path to the public deployment. Teachers on the public address do not need to be on the school network.
- Personal keys still stay in the teacher's browser. School keys still stay on the school installation. This feature must not create a new path that sends either key to the central site for storage.
- For this testing release, ordinary protected transit plus a no-store rule is enough. The central forwarding path may still be able to read school visit contents while carrying them. That is an accepted limit of getting the first public path working.
- Complete end-to-end unreadability by the central site will come later, together with the planned move away from the Teatime Teachers hostname. That later privacy work may change the public address form. It does not require throwing away this first named, health-gated share.
- Cross-site cookie isolation is a known limit of this testing hostname. The later move to a secondary site is planned and is not part of this feature.
- Payment, subscription checks, and paid remote access remain out of scope.

## Out of Scope

- Complete end-to-end unreadability of school visit contents by the central site.
- Moving shared school addresses onto a separate site from Teatime Teachers.
- Central storage of school application data.
- Remote administration of school accounts, keys, or records.
- Remote command execution on the school machine.
- Making the school's private local address reachable from the public internet.
- A second central sign-in in front of the local school copy.
- Payment verification, subscription checks, or paid remote access.
- Changing the local installation into the central public site.
