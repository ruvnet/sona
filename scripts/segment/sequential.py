"""TotalSegmentator 2.18.0 CLI with nnU-Net 2.6.4 sequential inference for restricted CPUs."""
if __name__=='__main__':
    from totalsegmentator.bin.TotalSegmentator import main
    from totalsegmentator.config import setup_nnunet
    setup_nnunet()
    from totalsegmentator.nnunet import nnUNetPredictor

    def sequential(self, src, dest, *, save_probabilities, overwrite,
                   num_processes_preprocessing, num_processes_segmentation_export,
                   folder_with_segs_from_prev_stage, num_parts, part_id,
                   use_cropped_logits_resampling=False):
        if num_parts!=1 or part_id!=0:
            raise ValueError('Only single part inference is supported.')
        # Reduced CPU tiles for synthetic QA only. Changes the field of view.
        import os
        if os.getenv("SOMA_SMALL_TILE")=="1":
            self.configuration_manager.configuration["patch_size"]=[64,64,64]
        return self.predict_from_files_sequential(
            src, dest, save_probabilities=save_probabilities, overwrite=overwrite,
            folder_with_segs_from_prev_stage=folder_with_segs_from_prev_stage,
            use_cropped_logits_resampling=use_cropped_logits_resampling)
    nnUNetPredictor.predict_from_files=sequential
    main()
