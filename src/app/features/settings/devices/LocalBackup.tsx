/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import React, { FormEventHandler, useCallback, useEffect, useState } from 'react';
import { Box, Button, Checkbox, Chip, color, Icon, Icons, Spinner, Text, toRem } from 'folds';
import { useAtomValue } from 'jotai';
import FileSaver from 'file-saver';
import { RoomKeys } from 'neurone/lib/crypto/machine';
import { allRoomsAtom } from '../../../state/room-list/roomList';
import { useRoomHeroes } from '../../../hooks/storage/useRoomHeros';
import { useGetRoomName } from '../../../hooks/storage/useGetRoomName';
import { useObservableValue } from '../../../hooks/useObservableValue';
import { SelectRoomButton } from '../../message-search/SearchFilters';
import { SequenceCard } from '../../../components/sequence-card';
import { SettingTile } from '../../../components/setting-tile';
import { SequenceCardStyle } from '../styles.css';
import { PasswordInput } from '../../../components/password-input';
import { ConfirmPasswordMatch } from '../../../components/ConfirmPasswordMatch';
import { AsyncStatus, useAsyncCallback } from '../../../hooks/useAsyncCallback';
import { useAlive } from '../../../hooks/useAlive';
import { useFilePicker } from '../../../hooks/useFilePicker';
import { useClient } from '../../../hooks/useClient';
import { getMxIdLocalPart, getMxIdServer } from '../../../utils/matrix';
import { formatFileTimestamp } from '../../../utils/time';

const toSafeFilenamePart = (value: string): string => {
  const safe = value
    .replace(/[<>:"/\\|?*]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60)
    .replace(/[. ]+$/g, '');
  return safe || 'Unknown';
};

function ExportKeys() {
  const ct = useClient();
  const alive = useAlive();

  const rooms = useAtomValue(allRoomsAtom);
  const encrypted = useObservableValue(ct.encryptedRooms);
  const leftRooms = useObservableValue(ct.rooms.leave);
  const getRoomName = useGetRoomName(useRoomHeroes());
  const [selective, setSelective] = useState(false);
  const [includeFormerRooms, setIncludeFormerRooms] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const missingSelection = selective && selected.length === 0;

  const getExportRoomName = useCallback(
    (roomId: string) => {
      const name = getRoomName(roomId);
      return name && name !== 'Unknown' ? name : roomId;
    },
    [getRoomName]
  );

  const joinedEncryptedRooms = rooms.filter((id) => encrypted.has(id));
  const formerEncryptedRooms = leftRooms.filter((id) => encrypted.has(id) && !rooms.includes(id));
  const availableRooms = includeFormerRooms
    ? [...joinedEncryptedRooms, ...formerEncryptedRooms]
    : joinedEncryptedRooms;

  const handleIncludeFormerRoomsChange = (include: boolean) => {
    setIncludeFormerRooms(include);
    if (!include) {
      setSelected((ids) => ids.filter((id) => joinedEncryptedRooms.includes(id)));
    }
  };

  const [exportState, exportKeys] = useAsyncCallback<void, Error, [string]>(
    useCallback(
      async (password) => {
        const keysJSON = selective
          ? await ct.machine.roomKeys.exportSelectedRoomKeysToJson(new Set(selected))
          : await ct.machine.roomKeys.exportRoomKeysToJson();
        if (selective && JSON.parse(keysJSON).length === 0) {
          throw new Error('No keys are available on this device for the selected rooms.');
        }
        const scope = selective ? `Selected Rooms (${selected.length})` : 'All Rooms';
        const selectedRoomNames = selective
          ? selected
              .slice(0, 2)
              .map((id) => toSafeFilenamePart(getExportRoomName(id)))
              .join(', ')
          : '';
        const extraRoomCount =
          selective && selected.length > 2 ? ` (+${selected.length - 2} more)` : '';
        const scopeLabel = selectedRoomNames
          ? `${scope} - ${selectedRoomNames}${extraRoomCount}`
          : scope;

        const encKeys = RoomKeys.encryptExportedRoomKeys(keysJSON, password, 500000);

        const blob = new Blob([encKeys], {
          type: 'text/plain;charset=us-ascii',
        });

        const now = new Date();

        const username = getMxIdLocalPart(ct.session.userId);
        const server = getMxIdServer(ct.session.userId);
        FileSaver.saveAs(
          blob,
          `Keys Backup - ${scopeLabel} - ${username} (${server}) - ${formatFileTimestamp(now)}.txt`
        );
      },
      [ct, selective, selected, getExportRoomName]
    )
  );

  const exporting = exportState.status === AsyncStatus.Loading;

  const handleSubmit: FormEventHandler<HTMLFormElement> = (evt) => {
    evt.preventDefault();
    if (exporting || missingSelection) return;

    const { passwordInput, confirmPasswordInput } = evt.target as HTMLFormElement & {
      passwordInput: HTMLInputElement;
      confirmPasswordInput: HTMLInputElement;
    };

    const password = passwordInput.value;
    const confirmPassword = confirmPasswordInput.value;

    if (password !== confirmPassword) return;

    exportKeys(password).then(() => {
      if (alive()) {
        passwordInput.value = '';
        confirmPasswordInput.value = '';
      }
    });
  };

  return (
    <SettingTile>
      <Box as="form" onSubmit={handleSubmit} direction="Column" gap="100">
        <Text size="L400">Export keys for</Text>
        <Box gap="200" alignItems="Center" wrap="Wrap">
          {[false, true].map((selectedOnly) => (
            <Chip
              key={String(selectedOnly)}
              type="button"
              variant={selective === selectedOnly ? 'Success' : 'Surface'}
              aria-pressed={selective === selectedOnly}
              before={selective === selectedOnly && <Icon size="100" src={Icons.Check} />}
              outlined
              disabled={exporting}
              onClick={() => setSelective(selectedOnly)}
            >
              <Text size="T200">{selectedOnly ? 'Selected rooms' : 'All rooms'}</Text>
            </Chip>
          ))}
        </Box>
        {selective && (
          <Box direction="Column" gap="100">
            {!exporting && (
              <Box gap="200" alignItems="Center" wrap="Wrap">
                <SelectRoomButton
                  roomList={availableRooms}
                  selectedRooms={selected}
                  onChange={(ids) => setSelected(ids ?? [])}
                  getRoomName={getExportRoomName}
                />
                <Box as="label" alignItems="Center" gap="100" style={{ cursor: 'pointer' }}>
                  <Checkbox
                    checked={includeFormerRooms}
                    onClick={() => handleIncludeFormerRoomsChange(!includeFormerRooms)}
                    variant="Primary"
                    size="100"
                    disabled={exporting}
                  />
                  <Text size="T200">
                    Include former encrypted rooms
                    {formerEncryptedRooms.length > 0 ? ` (${formerEncryptedRooms.length})` : ''}
                  </Text>
                </Box>
              </Box>
            )}
            {selected.map((id) => (
              <Text key={id} size="T200" style={{ overflowWrap: 'anywhere' }}>
                {getExportRoomName(id)} ({id})
              </Text>
            ))}
            <Text size="T200">
              This includes all locally available message keys for the selected rooms.
            </Text>
          </Box>
        )}
        <Box gap="200" alignItems="End">
          <ConfirmPasswordMatch initialValue>
            {(match, doMatch, passRef, confPassRef) => (
              <>
                <Box grow="Yes" direction="Column" gap="100">
                  <Text size="L400">New Password</Text>
                  <PasswordInput
                    ref={passRef}
                    name="passwordInput"
                    size="400"
                    variant="Secondary"
                    radii="300"
                    required
                    onChange={doMatch}
                    readOnly={exporting}
                    autoFocus
                  />
                </Box>
                <Box grow="Yes" direction="Column" gap="100">
                  <Text size="L400">Confirm Password</Text>
                  <PasswordInput
                    ref={confPassRef}
                    style={{ color: match ? undefined : color.Critical.Main }}
                    name="confirmPasswordInput"
                    size="400"
                    variant="Secondary"
                    radii="300"
                    required
                    onChange={doMatch}
                    readOnly={exporting}
                  />
                </Box>
              </>
            )}
          </ConfirmPasswordMatch>
          <Button
            type="submit"
            size="400"
            variant="Secondary"
            fill="Soft"
            outlined
            radii="300"
            disabled={exporting || missingSelection}
            before={exporting ? <Spinner size="200" variant="Secondary" fill="Soft" /> : undefined}
          >
            <Text as="span" size="B400">
              Export
            </Text>
          </Button>
        </Box>
        {exportState.status === AsyncStatus.Error && (
          <Text size="T200" style={{ color: color.Critical.Main }}>
            <b>{exportState.error.message}</b>
          </Text>
        )}
      </Box>
    </SettingTile>
  );
}

function ExportKeysTile() {
  const [expand, setExpand] = useState(false);

  return (
    <>
      <SettingTile
        title="Export Messages Data"
        description="Save password protected copy of encryption data on your device to decrypt messages later."
        after={
          <Box>
            <Button
              type="button"
              onClick={() => setExpand(!expand)}
              size="300"
              variant="Secondary"
              fill="Soft"
              outlined
              radii="300"
              before={
                <Icon size="100" src={expand ? Icons.ChevronTop : Icons.ChevronBottom} filled />
              }
            >
              <Text as="span" size="B300" truncate>
                {expand ? 'Collapse' : 'Expand'}
              </Text>
            </Button>
          </Box>
        }
      />
      {expand && <ExportKeys />}
    </>
  );
}

type ImportKeysProps = {
  file: File;
  onDone?: () => void;
};
function ImportKeys({ file, onDone }: ImportKeysProps) {
  const ct = useClient();
  const alive = useAlive();

  const [decryptState, decryptFile] = useAsyncCallback<void, Error, [string]>(
    useCallback(
      async (password) => {
        const encKeys = await file.text();
        const keysJson = RoomKeys.decryptExportedRoomKeys(encKeys, password);

        await ct.machine.roomKeys.importRoomKeysFromJson(keysJson, () => undefined);
      },
      [file, ct]
    )
  );

  const decrypting = decryptState.status === AsyncStatus.Loading;

  useEffect(() => {
    if (decryptState.status === AsyncStatus.Success) {
      onDone?.();
    }
  }, [onDone, decryptState]);

  const handleSubmit: FormEventHandler<HTMLFormElement> = (evt) => {
    evt.preventDefault();
    if (decrypting) return;

    const { passwordInput } = evt.target as HTMLFormElement & {
      passwordInput: HTMLInputElement;
    };

    const password = passwordInput.value;

    if (!password) return;
    decryptFile(password).then(() => {
      if (alive()) {
        passwordInput.value = '';
      }
    });
  };

  return (
    <SettingTile>
      <Box as="form" onSubmit={handleSubmit} direction="Column" gap="100">
        <Box gap="200" alignItems="End">
          <Box grow="Yes" direction="Column" gap="100">
            <Text size="L400">Password</Text>
            <PasswordInput
              name="passwordInput"
              size="400"
              variant="Secondary"
              radii="300"
              required
              autoFocus
              readOnly={decrypting}
            />
          </Box>
          <Button
            type="submit"
            size="400"
            variant="Secondary"
            fill="Soft"
            outlined
            radii="300"
            disabled={decrypting}
            before={decrypting ? <Spinner size="200" variant="Secondary" fill="Soft" /> : undefined}
          >
            <Text as="span" size="B400">
              Decrypt
            </Text>
          </Button>
        </Box>
        {decryptState.status === AsyncStatus.Error && (
          <Text size="T200" style={{ color: color.Critical.Main }}>
            <b>{decryptState.error.message}</b>
          </Text>
        )}
      </Box>
    </SettingTile>
  );
}

function ImportKeysTile() {
  const [file, setFile] = useState<File>();
  const pickFile = useFilePicker(setFile);

  const handleDone = useCallback(() => {
    setFile(undefined);
  }, []);

  return (
    <>
      <SettingTile
        title="Import Messages Data"
        description="Load password protected copy of encryption data from device to decrypt your messages."
        after={
          <Box>
            {file ? (
              <Button
                style={{ maxWidth: toRem(200) }}
                type="button"
                onClick={() => setFile(undefined)}
                size="300"
                variant="Warning"
                fill="Solid"
                radii="300"
                before={<Icon size="100" src={Icons.File} filled />}
                after={<Icon size="100" src={Icons.Cross} />}
              >
                <Text as="span" size="B300" truncate>
                  {file.name}
                </Text>
              </Button>
            ) : (
              <Button
                type="button"
                onClick={() => pickFile('text/plain')}
                size="300"
                variant="Secondary"
                fill="Soft"
                outlined
                radii="300"
                before={<Icon size="100" src={Icons.ArrowRight} />}
              >
                <Text as="span" size="B300">
                  Import
                </Text>
              </Button>
            )}
          </Box>
        }
      />
      {file && <ImportKeys file={file} onDone={handleDone} />}
    </>
  );
}

export function LocalBackup() {
  return (
    <Box direction="Column" gap="100">
      <Text size="L400">Local Backup</Text>
      <SequenceCard
        className={SequenceCardStyle}
        variant="SurfaceVariant"
        direction="Column"
        gap="400"
      >
        <ExportKeysTile />
      </SequenceCard>
      <SequenceCard
        className={SequenceCardStyle}
        variant="SurfaceVariant"
        direction="Column"
        gap="400"
      >
        <ImportKeysTile />
      </SequenceCard>
    </Box>
  );
}
