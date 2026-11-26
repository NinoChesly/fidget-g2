// The app on Even's glasses: the phone page in the Even app's page, the lens through Even's bridge, the hosted server.

import { start } from './app';
import { realBridge } from './bridge';
import { SERVER_URL } from './config';

start({ bridge: realBridge, url: SERVER_URL, phone: document.getElementById('app') ?? document.body, tour: document.body });
