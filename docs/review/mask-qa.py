"""Verify a downloaded or generated bright insert mask against ITK's RAS grid."""
import sys
import numpy as np
import SimpleITK as sitk
from pathlib import Path
p=Path(sys.argv[1])
ref=Path(sys.argv[2]) if len(sys.argv)>2 else Path('/tmp/soma-ct/reference.i16')
native=sitk.ReadImage(str(p))
assert native.GetSize()==(128,112,21)
ras=sitk.DICOMOrient(native,'RAS')
mask=sitk.GetArrayFromImage(ras)
truth=np.fromfile(ref,dtype='<i2').reshape(21,128,112)==2976
assert mask.shape==truth.shape
np.testing.assert_array_equal(mask,truth)
np.testing.assert_allclose(ras.GetSpacing(),[1.25,.875,3.25])
np.testing.assert_allclose(ras.GetOrigin(),[65,56.375,-32.5])
print('ITK matched',mask.size,'mask cells,',int(mask.sum()),'selected,',mask.sum()*np.prod(ras.GetSpacing()),'mm3')
