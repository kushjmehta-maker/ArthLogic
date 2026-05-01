from .nifty50_momentum import Nifty50MomentumRotation
from .low_vol_quality import LowVolQuality
from .bollinger_intraday import BollingerIntraday
from .base import Signal, StrategyBase

REGISTRY: dict[str, type[StrategyBase]] = {
    "nifty50_momentum_rotation": Nifty50MomentumRotation,
    "low_vol_quality": LowVolQuality,
    "bollinger_intraday": BollingerIntraday,
}

__all__ = ["Signal", "StrategyBase", "Nifty50MomentumRotation", "LowVolQuality", "BollingerIntraday", "REGISTRY"]
