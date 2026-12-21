import React, { useState } from 'react'
import {
  Button,
  Tooltip,
  Typography,
  TypographyVariant,
  createStyles,
  makeStyles,
} from '@material-ui/core'

import copyIcon from '@assets/widgets/user/copy-icon.svg'

type StyleProps = {
  iconSize: number
}

const useStyles = makeStyles(() =>
  createStyles({
    copyLinkDiv: {
      display: 'flex',
    },
    copyIcon: {
      marginRight: 5,
      width: (props: StyleProps) => props.iconSize,
    },
  }),
)

export type CopyButtonProps = {
  shortUrl: string
  buttonText?: string // if omitted, defaults to the url to copy
  iconSize: number
  variant?: TypographyVariant
  stopPropagation?: boolean
}

export default function CopyButton({
  iconSize,
  buttonText,
  shortUrl,
  stopPropagation,
  variant,
}: CopyButtonProps) {
  const classes = useStyles({ iconSize })
  const urlToCopy = `${document.location.protocol}//${document.location.host}/${shortUrl}`
  const [tooltipOpen, setTooltipOpen] = useState(false)
  const [tooltipText, setTooltipText] = useState('')

  return (
    <Tooltip
      PopperProps={{
        disablePortal: true,
      }}
      title={tooltipText}
      open={tooltipOpen}
      onClose={() => setTooltipOpen(false)}
      placement="top"
      arrow
    >
      <Button
        onClick={async (e) => {
          if (stopPropagation) {
            e.stopPropagation()
          }
          try {
            await navigator.clipboard.writeText(urlToCopy)
            setTooltipText('Short link copied')
          } catch {
            setTooltipText('Could not copy short link')
          }
          setTooltipOpen(true)
        }}
      >
        <div className={classes.copyLinkDiv}>
          <img
            className={classes.copyIcon}
            src={copyIcon}
            alt="Copy short link"
          />
          <Typography variant={variant || 'subtitle2'}>
            {buttonText || urlToCopy}
          </Typography>
        </div>
      </Button>
    </Tooltip>
  )
}
