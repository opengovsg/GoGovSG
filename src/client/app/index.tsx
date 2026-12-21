import React from 'react'
import { render } from 'react-dom'

import { createHashHistory } from 'history'

import Root from './components/pages/RootPage'
import { i18nInit } from './i18n'
import store from './store'

const history = createHashHistory()

i18nInit.then(() =>
  render(
    <Root store={store} history={history} />,
    document.getElementById('root'),
  ),
)
