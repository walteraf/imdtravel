FROM golang:1.21-alpine

WORKDIR /app

COPY go.mod go.mod

RUN go mod download

COPY main.go main.go

RUN go build -o mocks main.go

EXPOSE 8081 8082 8083

CMD ["./mocks"]
