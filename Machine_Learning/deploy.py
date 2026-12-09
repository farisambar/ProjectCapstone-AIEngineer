from pathlib import Path
import modal

ROOT = Path(__file__).resolve().parent
MODEL = ROOT / 'model_artifacts_daily_17_simple' / 'daily_ingredient_usage_forecaster.joblib'

image = (modal.Image.debian_slim(python_version='3.13')
         .apt_install('libgomp1')
         .pip_install_from_requirements(str(ROOT / 'requirements.txt'))
         .env({'OMP_NUM_THREADS': '1', 'OPENBLAS_NUM_THREADS': '1'})
         .add_local_file(str(ROOT / 'api.py'), '/root/api.py')
         .add_local_file(str(MODEL), '/root/daily_ingredient_usage_forecaster.joblib'))

app = modal.App('daily-ingredient-forecast')


@app.function(image=image, cpu=1.0, memory=1024, min_containers=0,
              max_containers=1, scaledown_window=5, timeout=60)
@modal.asgi_app(requires_proxy_auth=True)
def serve():
    from api import create_app
    return create_app('/root/daily_ingredient_usage_forecaster.joblib')
