"""Create a deterministic nonhuman CT test object and an independent ITK reference.

Run with pydicom 3, SimpleITK 2 and NumPy. No input DICOM is read.
"""
from pathlib import Path
import sys
from uuid import uuid5, NAMESPACE_URL
import json

import numpy as np
import pydicom
import SimpleITK as sitk
from pydicom.pixels import apply_windowing
from pydicom.dataset import FileDataset, FileMetaDataset
from pydicom.uid import CTImageStorage, ExplicitVRLittleEndian, PYDICOM_IMPLEMENTATION_UID

root = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/soma-ct")
stack = root / "valid"
negative = root / "invalid"
stack.mkdir(exist_ok=True, parents=True)
negative.mkdir(exist_ok=True, parents=True)
rows, cols, depth = 112, 128, 21
pitch_x, pitch_y, pitch_z = 0.875, 1.25, 3.25
slope, intercept = 2, -24
# RAS x increases with the image row. RAS y decreases with the image column.
origin_lps = (65.0, -54.75, -32.5)
iop = [0, 1, 0, -1, 0, 0]
r, c = np.mgrid[0:rows, 0:cols]
x, y = (r - 55.5) * pitch_y, (63.5 - c) * pitch_x
uid = lambda name: "2.25." + str(uuid5(NAMESPACE_URL, "urn:soma:synthetic:ct:v1:" + str(name)).int)
expected = []
for k in range(depth):
    z = (k - 10) * pitch_z
    radius = np.sqrt((x/61)**2 + (y/46)**2 + (z/44)**2)
    # Deliberately geometric phantom. Left insert is brightest, right insert dark.
    raw = np.full((rows, cols), -500, dtype=np.int16)
    raw[radius < 1] = 490
    raw[radius < .94] = 12 + 2*k
    raw[((x+31)**2 + (y-10)**2 + z*z) < 17**2] = 1500
    raw[((x-31)**2 + (y-10)**2 + z*z) < 13**2] = -300
    raw[(abs(x) < 8) & (abs(y+20) < 9) & (abs(z) < 24)] = 225
    raw[(abs(x) < 2.5) & (y > 13) & (y < 35) & (abs(z) < 22)] = 700
    # Reference values use signed arithmetic independently of the writer.
    expected.append(raw.astype(np.int32) * slope + intercept)
    meta = FileMetaDataset()
    meta.MediaStorageSOPClassUID = CTImageStorage
    meta.MediaStorageSOPInstanceUID = uid(k)
    meta.TransferSyntaxUID = ExplicitVRLittleEndian
    meta.ImplementationClassUID = PYDICOM_IMPLEMENTATION_UID
    # Deliberately break correspondence between lexical, acquisition and spatial order.
    path = stack / f"phantom-{(k * 8 + 3) % depth:02d}.dcm"
    ds = FileDataset(str(path), {}, file_meta=meta, preamble=bytes(128))
    ds.SOPClassUID = CTImageStorage
    ds.SOPInstanceUID = uid(k)
    ds.StudyInstanceUID = uid("study")
    ds.SeriesInstanceUID = uid("series")
    ds.FrameOfReferenceUID = uid("frame")
    ds.PatientName = ds.PatientSex = ds.PatientBirthDate = ""
    ds.PatientID = "SYNTHETIC"
    ds.PatientIdentityRemoved = "YES"
    ds.SeriesDescription = "SOMA QA geometric test object"
    ds.StudyID = "TEST"
    ds.StudyDate = "20000101"
    ds.StudyTime = "120000"
    ds.ReferringPhysicianName = ds.AccessionNumber = ""
    ds.Manufacturer = "Synthetic test fixture"
    ds.ImageType = ["ORIGINAL", "PRIMARY", "AXIAL"]
    ds.Modality = "CT"
    ds.SeriesNumber = 1
    ds.AcquisitionNumber = 1
    ds.InstanceNumber = depth - k
    ds.PositionReferenceIndicator = ""
    ds.PatientPosition = "HFS"
    ds.KVP = ""
    ds.ImagePositionPatient = [origin_lps[0], origin_lps[1], origin_lps[2] + k * pitch_z]
    ds.ImageOrientationPatient = iop
    ds.PixelSpacing = [pitch_y, pitch_x]
    ds.SliceThickness = 2.5
    ds.SpacingBetweenSlices = pitch_z
    ds.Rows, ds.Columns = rows, cols
    ds.SamplesPerPixel = 1
    ds.PhotometricInterpretation = "MONOCHROME2"
    ds.BitsAllocated = 16
    ds.BitsStored = 12
    ds.HighBit = 11
    ds.PixelRepresentation = 1
    ds.RescaleType = "HU"
    ds.RescaleSlope, ds.RescaleIntercept = slope, intercept
    ds.WindowCenter, ds.WindowWidth = 160, 1800
    # A decoder has to sign extend bit 11. Bit 15 is always zero.
    ds.PixelData = (raw.astype("<u2") & 0x0fff).tobytes()
    ds.save_as(path, enforce_file_format=True)
    assert np.array_equal(pydicom.dcmread(path).pixel_array, raw)
    if k == 10:
        for key,value in [("PixelSpacing",[pitch_x,pitch_y]),
                          ("ImagePositionPatient",[origin_lps[0]+7,origin_lps[1],0]),
                          ("StudyInstanceUID",uid("foreign-study"))]:
            original = getattr(ds,key)
            setattr(ds,key,value)
            ds.save_as(negative / (key+".dcm"), enforce_file_format=True)
            setattr(ds,key,original)
        substitute = path.name

# Decode the shuffled files using a second parser. Assert native values first,
# then reorient using ITK rather than a copy of the JavaScript transformation.
reader = sitk.ImageSeriesReader()
reader.SetImageIO("GDCMImageIO")
paths = reader.GetGDCMSeriesFileNames(str(stack), uid("series"))
assert len(paths) == depth
reader.SetFileNames(paths)
native = reader.Execute()
assert np.array_equal(sitk.GetArrayFromImage(native), np.stack(expected))
np.testing.assert_allclose(native.GetSpacing(), [pitch_x, pitch_y, pitch_z])
ras = sitk.DICOMOrient(native, "RAS")
np.testing.assert_allclose(ras.GetDirection(), [-1,0,0, 0,-1,0, 0,0,1])
voxels = sitk.GetArrayFromImage(ras).astype("<i2")
voxels.tofile(root/"reference.i16")
# Both tails of the file window are exceeded by the generated test object.
# Use pydicom for the independent VOI transform, then quantize to display bytes.
windowed = apply_windowing(voxels, pydicom.dcmread(paths[0]))
display = np.rint((windowed-windowed.min())*255/np.ptp(windowed)).astype(np.uint8)
display.tofile(root/"reference.u8")
reference = {
    "shape": ras.GetSize(),
    "spacing": ras.GetSpacing(),
    "offset": [v*s for v,s in zip(ras.GetOrigin(),(-1,-1,1))],
    "substitute": substitute,
    "slices": depth,
    "voxelCount": int(voxels.size),
    "values": [int(voxels.min()),int(voxels.max())]
}
(root/"reference.json").write_text(json.dumps(reference, indent=2))
print(stack, reference)
