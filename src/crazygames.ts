type CrazyGamesAdCallbacks = {
  adStarted?: () => void;
  adFinished?: () => void;
  adError?: (error: unknown) => void;
};

type CrazyGamesSDK = {
  init: () => Promise<void>;
  game: {
    loadingStart: () => void;
    loadingStop: () => void;
    gameplayStart: () => void;
    gameplayStop: () => void;
  };
  ad: {
    requestAd: (type: 'midgame' | 'rewarded', callbacks?: CrazyGamesAdCallbacks) => void;
  };
};

declare global {
  interface Window {
    CrazyGames?: { SDK?: CrazyGamesSDK };
  }
}

let sdkPromise: Promise<CrazyGamesSDK | null> | null = null;
let lastMidgameAd = 0;

function getSDK(): Promise<CrazyGamesSDK | null> {
  if (!sdkPromise) {
    sdkPromise = (async () => {
      const sdk = window.CrazyGames?.SDK;
      if (!sdk) return null;
      try {
        await sdk.init();
        return sdk;
      } catch {
        return null;
      }
    })();
  }
  return sdkPromise;
}

/** Initialize the platform SDK without making the game depend on it. */
export async function initCrazyGames(): Promise<void> {
  const sdk = await getSDK();
  if (!sdk) return;
  try {
    sdk.game.loadingStart();
    sdk.game.loadingStop();
  } catch {
    // The game remains playable if the platform SDK is unavailable.
  }
}

export function crazyGamesGameplayStart(): void {
  void getSDK().then((sdk) => {
    try {
      sdk?.game.gameplayStart();
    } catch {
      // Ignore SDK errors outside the CrazyGames environment.
    }
  });
}

export function crazyGamesGameplayStop(): void {
  void getSDK().then((sdk) => {
    try {
      sdk?.game.gameplayStop();
    } catch {
      // Ignore SDK errors outside the CrazyGames environment.
    }
  });
}

/** Request a midgame ad at a natural break, at most once every three minutes. */
export function requestCrazyGamesMidgameAd(): void {
  const now = Date.now();
  if (now - lastMidgameAd < 180_000) return;
  lastMidgameAd = now;

  void getSDK().then((sdk) => {
    try {
      sdk?.ad.requestAd('midgame');
    } catch {
      // Ads are optional; never interrupt a completed race.
    }
  });
}
