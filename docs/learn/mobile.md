# Mobile anatomy controls

On a narrow portrait screen the model and detail sheet split the workspace between the app bars. Tap the sheet heading to move through reading, expanded and compact views. Drag its handle vertically to choose a height. The heading remains accessible while the body text scrolls. Escape returns an expanded panel to its reading height. Reduced motion settings skip the slide. The tablet layout keeps the information beside the model.

Opening the atlas or function list pauses playback. Search works on the local catalog. The full list is in a scrollable panel with a category selector, explicit close button and backdrop. The list responds to the visible viewport height when a keyboard opens. Closing it returns focus to the browse button. Selecting a structure in compact mode reopens the reading view.

## Fit checks

The camera uses the measured workspace after the navigation bars, margins and sheet. The sheet reserves a minimum model and controls region of 172 CSS pixels when at least 258 pixels of workspace height are available. A local computation checked both structure and function sizing at every integer workspace height from 300 to 1300 inclusive. All 2,002 checks preserved ordered stop heights and this minimum region. This calculation does not cover physical touch behavior.

## Interaction checks

1. Open Brain. Expand and collapse the details by tapping the heading and dragging the handle. Rotate the model and return to the reading height.
2. Browse, search for memory and choose Left hippocampus. Confirm the deep view and read the full card.
3. Open Remembering a place. Start, pause, advance and return. Check that the stage number and current landmark remain visible.
4. Select Organs, then Stomach. Animate mixing and scrub the cycle. Resize or turn the device and confirm the controls still fit.
5. At a 320 by 568 viewport repeat the list search with the keyboard visible, then verify the stage and controls are reachable after dismissal.
