"""python docs/interop/generate_mr.py /tmp/soma-mr
Use the existing CT test dependencies. Only mathematical coordinate data are written.
"""
from pathlib import Path
import itertools
import json
import sys
from uuid import uuid5, NAMESPACE_URL
import numpy as np
import SimpleITK as sitk
from pydicom.dataset import FileDataset, FileMetaDataset
from pydicom.uid import MRImageStorage, ImplicitVRLittleEndian, PYDICOM_IMPLEMENTATION_UID

root = Path(sys.argv[1] if len(sys.argv)>1 else "/tmp/soma-mr")
stack = root / "valid"
stack.mkdir(exist_ok=True,parents=True)
nx, ny, nz = 43, 31, 13
dx, dy, dz = .75, 1.375, 2.625
origin = np.array([18.375,-27.25,-16.125])
u, v = [.8,.6,0], [-.48,.64,.6]
normal = np.cross(u,v)
uid = lambda s: '2.25.'+str(uuid5(NAMESPACE_URL,'urn:soma:oblique:mr:v1:'+str(s)).int)
# Give each voxel a distinct unsigned intensity, including values above 32767.
signal = (np.arange(nx*ny*nz)*3+5000).reshape(nz,ny,nx).astype('<u2')
for k in range(nz):
    meta = FileMetaDataset()
    meta.MediaStorageSOPClassUID = MRImageStorage
    meta.MediaStorageSOPInstanceUID = uid(k)
    meta.TransferSyntaxUID = ImplicitVRLittleEndian
    meta.ImplementationClassUID = PYDICOM_IMPLEMENTATION_UID
    path = stack / f"object-{(k*5+2)%nz:02d}.dcm"
    ds = FileDataset(str(path), {}, file_meta=meta, preamble=bytes(128))
    ds.SOPClassUID,ds.SOPInstanceUID = MRImageStorage,uid(k)
    ds.StudyInstanceUID,ds.SeriesInstanceUID,ds.FrameOfReferenceUID = uid('study'),uid('series'),uid('frame')
    ds.PatientName=ds.PatientSex=ds.PatientBirthDate=''
    ds.PatientID='SYNTHETIC'
    ds.PatientIdentityRemoved='YES'
    ds.StudyID='TEST'
    ds.StudyDate='20000101'
    ds.StudyTime='120000'
    ds.ReferringPhysicianName=ds.AccessionNumber=''
    ds.Modality='MR'
    ds.Manufacturer='Synthetic'
    ds.ImageType=['ORIGINAL','PRIMARY','M']
    ds.SeriesNumber=1
    ds.InstanceNumber=k+1
    ds.ScanningSequence='SE'
    ds.SequenceVariant='NONE'
    ds.MRAcquisitionType='2D'
    ds.ScanOptions=''
    ds.EchoTime=20
    ds.RepetitionTime=600
    ds.EchoTrainLength=1
    ds.ImageOrientationPatient=u+v
    ds.ImagePositionPatient=[f'{n:.7f}' for n in origin+normal*dz*k]
    ds.PixelSpacing=[dy,dx]
    ds.SliceThickness=2.125
    ds.SpacingBetweenSlices=dz
    ds.Rows,ds.Columns=ny,nx
    ds.SamplesPerPixel=1
    ds.PhotometricInterpretation='MONOCHROME2'
    ds.BitsAllocated=ds.BitsStored=16
    ds.HighBit=15
    ds.PixelRepresentation=0
    ds.PixelData=signal[k].tobytes()
    ds.save_as(path,enforce_file_format=True)

reader=sitk.ImageSeriesReader()
reader.SetImageIO('GDCMImageIO')
files=reader.GetGDCMSeriesFileNames(str(stack),uid('series'))
assert len(files)==nz
reader.SetFileNames(files)
image=reader.Execute()
data=sitk.GetArrayFromImage(image)
assert np.array_equal(data,signal)
data.astype('<u2').tofile(root/'reference.u16')
def ras(ijk):
    l,p,s=image.TransformIndexToPhysicalPoint(ijk)
    return [-l,-p,s]
points=list(itertools.product([0,21,42],[0,15,30],[0,6,12]))+[(2,11,3),(37,27,10),(19,2,10)]
ref={'size':image.GetSize(),'spacing':image.GetSpacing(),'direction':image.GetDirection(),
     'origin':image.GetOrigin(),'points':[[idx,ras(idx),image.GetPixel(idx)] for idx in points]}
(root/'reference.json').write_text(json.dumps(ref))
print('GDCM verified',data.size,'unsigned intensities in',stack)
