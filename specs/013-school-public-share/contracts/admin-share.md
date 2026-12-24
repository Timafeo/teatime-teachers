# Contract: Admin School Sharing

The controls live on `/admin/installations` on the central site. Only a signed-in `teatime_admin` may assign, rename, or withdraw a public name. Anyone else is sent away and makes no sharing change.

The existing installation status remains. Sharing is added to each installation card.

## Assign

The administrator types a public name such as `RISS`. The product stores `riss` and shows:

`https://school.teatimeteachers.com/riss`

Assignment succeeds only when the installation has recent contact and application health `healthy`.

## Rename and withdraw

- Rename replaces the stored name if the new name is valid and unused.
- Withdraw clears the name. The old public path stops serving that installation.

Neither action changes the installation identity, local address, or school data.

## Visible state

For each installation the page shows:

- Whether a public name is assigned
- The shareable address, when a name is assigned
- Whether that address is currently serving
- If it is not serving, whether the cause is no recent contact, unhealthy application, or no live public path

## Sentences

| Moment | Sentence |
| --- | --- |
| Name assigned | This school is shared at the address below. |
| Serving | The public address is serving this school. |
| Paused, no recent contact | The public address is paused because this installation has not reported recently. |
| Paused, unhealthy | The public address is paused because the application is not healthy. |
| Paused, no tunnel | The public address is paused because the school copy is not connected for public visits. |
| Name refused, health | A public name can be given only after this installation has checked in and is healthy. |
| Name refused, taken | That public name is already used by another installation. |
| Name refused, invalid | Use only letters, numbers, and hyphens, up to 40 characters. |
| Name withdrawn | This school is no longer shared. |

## Form posts

Admin forms post to central admin routes. Those routes require `teatime_admin`, reject secret fields, and redirect back to `/admin/installations` with an error flag when assignment fails.
