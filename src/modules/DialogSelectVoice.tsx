import * as React from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import InputLabel from '@mui/material/InputLabel';
import OutlinedInput from '@mui/material/OutlinedInput';
import MenuItem from '@mui/material/MenuItem';
import FormControl from '@mui/material/FormControl';
import Select, {SelectChangeEvent} from '@mui/material/Select';

import {TTElement, setTimeTableStorage} from "./DefaultSetting";
import {voices} from "./Voices";

export type DialogSelectVoiceProps = {
  timeTable: TTElement[],
  setTimeTable: React.Dispatch<TTElement[]>
}

export const DialogSelectVoice: React.VFC<DialogSelectVoiceProps> = ({timeTable, setTimeTable}) => {
  const [open, setOpen] = React.useState(false);
  const [voice, setVoice] = React.useState<string>('');

  const handleChange = (event: SelectChangeEvent<typeof voice>) => {
    setVoice(event.target.value);
  };

  const handleClickOpen = () => {
    setOpen(true);
  };

  const handleClose = (event: React.SyntheticEvent<unknown>, reason?: string) => {
    setOpen(false);
  };

  const handleVoiceAllChange = () => {
    setOpen(false);
    setVoice('');

    if (voice === '') {
      return
    }

    const newTimeTable: TTElement[] = timeTable.map((row) => ({...row, voice}))

    setTimeTable(newTimeTable)
    setTimeTableStorage(newTimeTable);
  };


  return (
    <div>
      <Button size="small" onClick={handleClickOpen} sx={{fontSize: 12, minWidth: 0, py: 0}}>一括設定…</Button>
      <Dialog open={open} onClose={handleClose}>
        <DialogTitle>すべての時刻の声を変える</DialogTitle>
        <DialogContent>
          <Box component="form" sx={{display: 'flex', flexWrap: 'wrap'}}>
            <FormControl sx={{m: 1, minWidth: 120}}>
              <InputLabel id="all-voice-label">声</InputLabel>
              <Select
                labelId="all-voice-label"
                value={voice}
                onChange={handleChange}
                input={<OutlinedInput label="声" />}
                sx={{minWidth: 240}}
              >
                {voices.map((v) => (
                  <MenuItem key={v.value} value={v.value}>
                    {v.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>やめる</Button>
          <Button onClick={handleVoiceAllChange} variant="contained" disabled={voice === ''}>変更する</Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}
