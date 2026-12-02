# User guide

1. Start `python3 web_server.py` and open the displayed URL.
2. Drag upward/downward in the endoscopy view (or use the mouse wheel or W/S)
   to insert or withdraw. The insertion display measures distance from the oral
   start in synthetic model units.
3. Use arrow keys, sliders, or a paired phone to steer. Q/E rotates the shaft.
4. At the pharynx, upward steering selects the laryngeal route; a neutral/down
   direction selects the esophagus. Later airway forks use lateral steering.
   With **Anatomy labels** enabled, the fork message previews the branch
   selected by your current steering.
5. Use **Reset neutral pose** whenever the phone is moved to a new holding pose.
6. Free exploration permits either lumen. Entering the larynx displays an
   upper-GI orientation cue and you can keep advancing or withdraw.
7. Select **Training** and choose the duodenum or a segmental bronchus. A new
   task or **Reset** starts at the mouth and clears the attempt. The target
   is marked reached halfway along its synthetic segment. Entering the
   opposite lumen from the pharynx counts once per entry until the target is
   reached. Withdraw to the pharynx to try again.

### Phone connection

Open **Connect phone** on the PC, scan the QR code, and compare the six-digit
code before approving. The phone mirrors the PC view after approval. On the
phone, use **Enable motion control** and move it slightly to establish a
neutral pose. If motion data stops arriving, continue using the PC controls.
Fresh data resumes within the current pairing. If the phone asks for a new
QR code, reopen the pairing dialog and use **Disconnect phone and create a
new QR code** when that button is shown.

After pairing, swipe up on the phone's scope view to advance and down to
withdraw. Stop moving your finger to hold position.

On a wide PC screen, the controls are to the left of the view. On narrow
screens, the view comes first and the controls follow below it.
The **Overview** panel shows the synthetic model alongside the endoscope.
The yellow dot marks the tip, the arrow shows its viewing direction, and
the light blue line shows the upper-GI route. Drag the overview to rotate
it independently of the endoscope. Under **Surrounding structures**, use the
checkboxes to show schematic lungs, heart, liver, and body surface individually.
The **Overview** button toggles the panel.
Use **Anatomy labels** at the top of the controls or beneath the phone view to
toggle the current location and labels in the view. In the digestive route,
the dot marks a nearby visible opening such as the cardia or pylorus, or the
local wall when the next opening is out of view. Green checklist entries were encountered
by the prototype's position rule; they are not evidence of adequate clinical
inspection. The 22-site labels follow GastroHUN codes, while view direction,
adequacy and retroflex mechanics are not yet validated.

A right phone tilt aims the tip right, so existing landmarks move left in the
image. Axial rotation is a separate input. Reset the neutral pose after
changing your grip.

### CT airway mode

Select **CT airway mode** to load AeroPath case 4 at a 6 mm test diameter.
The endoscope and overview update together. The overview shows the tip
and viewing direction, traveled path, and candidate paths. Optional local
OBJ and JSON loading remains available under **Open local files**.

