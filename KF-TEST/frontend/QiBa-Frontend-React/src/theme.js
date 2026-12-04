// theme.js
import { createTheme } from '@mui/material/styles';

const theme = createTheme({
  palette: {
    primary: {
      main: '#1154B6', // Replace with your desired primary color
      contrastText: '#ffffff',
    },
  },
  typography: {
    fontFamily: 'AvenirLTStd, sans-serif',
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          fontFamily: 'AvenirLTStd, sans-serif',
          borderRadius: '100px', 
          textTransform: 'none'
        },
      },
    },
  },
});

export default theme;
