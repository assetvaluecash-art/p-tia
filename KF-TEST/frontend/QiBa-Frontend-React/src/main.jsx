import './common/middleware/setupApiInterceptor.js'

import React from 'react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import 'bootstrap/dist/css/bootstrap.min.css';
import { Provider } from 'react-redux';
import { store } from './store/store';

import middlewareEngine from "./common/middleware/middlewareEngine.js";
import { authMiddleware, errorMiddleware, inactivityMiddleware } from "./common/middleware/commonMiddleware.js";



middlewareEngine.use(authMiddleware);
middlewareEngine.use(errorMiddleware);
middlewareEngine.use(inactivityMiddleware)





createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Provider store={store}>
      <App />
    </Provider>
  </StrictMode>,
)
