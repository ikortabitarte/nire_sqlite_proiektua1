import axios from "axios";

const api = axios.create({
  baseURL: "http://10.0.0.2:8000/api", // Jarri hemen zure ordenagailuaren IP lokala
  timeout: 10000, // 10 segundo pasatakoan konexiorik ez badago, errorea eman
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
});

export default api;
