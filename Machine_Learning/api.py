from datetime import date, timedelta
from pathlib import Path
from typing import Literal

import joblib
import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, ConfigDict, Field

MODEL_PATH = Path(__file__).resolve().parent / 'model_artifacts_daily_17_simple' / 'daily_ingredient_usage_forecaster.joblib'


class HistoryRow(BaseModel):
    model_config = ConfigDict(extra='forbid')
    tanggal: date
    id_bahan: int = Field(strict=True)
    total_pemakaian: float = Field(ge=0, allow_inf_nan=False)
    satuan_dasar: Literal['gram']


class PredictionRequest(BaseModel):
    model_config = ConfigDict(extra='forbid')
    prediction_date: date
    is_store_closed: Literal[0, 1]
    is_ramadan_period: Literal[0, 1]
    history: list[HistoryRow] = Field(min_length=476, max_length=476)


def build_features(request, bundle):
    t = request.prediction_date
    ids = bundle['selected_ids']
    dates = [t - timedelta(days=i) for i in range(28, 0, -1)]
    h = pd.DataFrame([row.model_dump() for row in request.history])
    expected = {(int(i), d) for i in ids for d in dates}
    actual = set(zip(h.id_bahan, h.tanggal))
    if h.duplicated(['id_bahan', 'tanggal']).any() or actual != expected:
        raise HTTPException(422, 'Histori harus lengkap: 17 ID yang didukung x 28 hari sebelum tanggal prediksi, tanpa duplikasi.')

    master = pd.DataFrame(bundle['supported_ingredients']).set_index('id_bahan')
    rows = []
    for iid in ids:
        u = h[h.id_bahan == iid].sort_values('tanggal').total_pemakaian
        rows.append(dict(
            id_bahan=iid,
            nama_bahan=master.loc[iid, 'nama_bahan'],
            kategori_vendor=master.loc[iid, 'kategori_vendor'],
            satuan_dasar='gram',
            is_store_closed=request.is_store_closed,
            is_ramadan_period=request.is_ramadan_period,
            day_of_week=t.weekday(),
            is_weekend=int(t.weekday() >= 4),
            day_of_month=t.day,
            month=t.month,
            week_of_year=t.isocalendar().week,
            is_payday_window=int(t.day >= 25 or t.day <= 5),
            lag_1=u.iloc[-1], lag_7=u.iloc[-7], lag_14=u.iloc[-14],
            rolling_mean_7=u.tail(7).mean(),
            rolling_std_7=u.tail(7).std(),
            rolling_mean_28=u.mean(),
        ))
    return pd.DataFrame(rows)


def create_app(model_path=MODEL_PATH):
    bundle = joblib.load(model_path)
    if len(set(bundle['selected_ids'])) != 17 or bundle['history_days'] != 28 or bundle['satuan_dasar'] != 'gram' or bundle['prediction_horizon'] != 1:
        raise ValueError('Bundle bukan model H+1 untuk 17 bahan yang diharapkan.')
    app = FastAPI(title='Daily Ingredient Usage Forecasting', version=str(bundle['model_version']))

    @app.get('/health')
    def health():
        return {'status': 'ok', 'algorithm': str(bundle['algorithm']),
                'model_version': str(bundle['model_version']), 'ingredient_count': 17}

    @app.get('/ingredients')
    def ingredients():
        return [{'id_bahan': int(i['id_bahan']), 'nama_bahan': i['nama_bahan'],
                 'satuan_dasar': 'gram'} for i in bundle['supported_ingredients']]

    @app.post('/predict')
    def predict(request: PredictionRequest):
        batch = build_features(request, bundle)
        x = pd.DataFrame(bundle['preprocessor'].transform(batch[bundle['features']]),
                         columns=bundle['feature_names'])
        predictions = np.maximum(bundle['model'].predict(x), 0)
        if not np.isfinite(predictions).all() or len(predictions) != len(batch):
            raise HTTPException(500, 'Model menghasilkan prediksi tidak valid.')
        result = [dict(tanggal=request.prediction_date.isoformat(), id_bahan=int(row.id_bahan),
                       nama_bahan=row.nama_bahan, satuan_dasar='gram', predicted_usage=float(value))
                  for row, value in zip(batch.itertuples(), predictions)]
        return {'model_version': str(bundle['model_version']), 'predictions': result}

    return app
