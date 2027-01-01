# Photo alignment

The overlay is an illustration. A photograph shows the outside of a body. Fitting the reference to visible landmarks cannot establish a person's internal anatomy. Distances, angles and tissue relationships on this illustration cannot support diagnosis, surgical planning or body measurements.

## Coordinate systems

The [render pipeline](renders.md) projects the reference from the front at 1,400 pixels per metre. The centre of each 1,080 × 2,520 image corresponds to the point (0, 0.86, 0) in atlas metres. Positive Y in the model projects upward. The exported `reference` points in [warp.js](../../dist/photo/warp.js) use bitmap pixels with the origin in the upper left. A pair is ordered from screen left to screen right. A frontal view puts the subject's right on screen left.

The four basic handles are the top centre of the head, midpoint of the floor under the feet and the two outer shoulder edges. Height and tilt come from the head and floor. Width comes from the shoulder separation projected perpendicular to this axis. A 1.72 m height and 0.416 m shoulder width define the reference frame. These dimensions are drawing guides for one atlas. A partial photograph can extrapolate handles beyond the image bounds.

## Deformation

With only four handles the renderer draws the entire layer in one affine pass. Optional shoulder, elbow, wrist, hip, knee and ankle pairs move the corresponding reference joints. The joint locations are approximate guides derived from the atlas and its bounding boxes. They are independent of the source of any suggested pose.

The correction mesh has 90 shared vertices and 144 triangles. Each triangle uses the affine transform determined by its three source and destination vertices. Adjacent triangles agree on their shared edge. Clipping extends by 0.88 output pixels to reduce antialiasing gaps. The layer is drawn at unit opacity on a transparent canvas. The viewer blends that entire canvas with the source image at the selected opacity. Offscreen triangles are culled. Draw requests use small regions of the source when the native layer dimensions match.

The renderer ignores missing, crossed and distant joint pairs. Wrist displacement is limited to 15% of the frame height and other joint pairs to 9.5%. The renderer reduces the entire correction if a triangle would reverse orientation or preserve less than 12% of its original projected area. If that fails, the basic placement remains. These thresholds limit visual artifacts. They do not measure confidence or anatomy. An upright, front facing person with slightly separated arms works best. A seated pose or crossed limbs can leave the overlay visibly misaligned.

## Verification

Run `node --test docs/photo/warp.test.mjs`. The tests cover all three crop presets and rotated views, exact projection of the twelve illustrative demo joints, positive triangle areas, stale data, edge coverage at three scales, bounded image crops and offscreen culling. The tests use a canvas command recorder. Browser rendering, pose estimation quality and timing on physical devices require separate checks.
